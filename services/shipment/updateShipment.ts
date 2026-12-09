import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";
import { updateShipmentSchema } from "@/lib/validations/update-shipment";
import { sendShipmentStatusEmail } from "@/services/email/sendShipmentStatusEmail";

export async function updateShipment(id: string, data: unknown) {
  // 1. Authorization
  await requireAdmin();

  // 2. Validation
  const parsed = updateShipmentSchema.safeParse(data);

  if (!parsed.success) {
    return {
      success: false,
      message: "Validation failed.",
      errors: parsed.error.flatten(),
    };
  }

  const {
    // Sender
    senderName,
    senderEmail,
    senderPhone,
    senderAddress,
    // Receiver
    receiverName,
    receiverEmail,
    receiverPhone,
    receiverAddress,
    // Route
    origin,
    destination,
    currentLocation,
    // Package
    weight,
    service,
    packageType,
    packageDescription,
    pieces,
    // Delivery
    expectedDelivery,
    // Payment
    shippingCost,
    currency,
    // Tracking update
    description,
    status,
  } = parsed.data;

  // 3. Fetch existing shipment (for email + "no changes" check)
  const shipment = await prisma.shipment.findUnique({ where: { id } });

  if (!shipment) {
    return {
      success: false,
      message: "Shipment not found.",
    };
  }

  // 4. "No changes" check — includes shippingCost and all editable fields
  const datesEqual =
    (shipment.expectedDelivery?.getTime() ?? null) ===
    (expectedDelivery?.getTime() ?? null);

  const nothingChanged =
    shipment.senderName === senderName &&
    shipment.senderEmail === senderEmail &&
    (shipment.senderPhone ?? "") === (senderPhone ?? "") &&
    (shipment.senderAddress ?? "") === (senderAddress ?? "") &&
    shipment.receiverName === receiverName &&
    shipment.receiverEmail === receiverEmail &&
    (shipment.receiverPhone ?? "") === (receiverPhone ?? "") &&
    (shipment.receiverAddress ?? "") === (receiverAddress ?? "") &&
    shipment.origin === origin &&
    shipment.destination === destination &&
    shipment.currentLocation === currentLocation &&
    (shipment.weight ?? 0) === weight &&
    (shipment.service ?? "") === service &&
    (shipment.packageType ?? "") === (packageType ?? "") &&
    (shipment.packageDescription ?? "") === (packageDescription ?? "") &&
    (shipment.pieces ?? 0) === pieces &&
    datesEqual &&
    (shipment.shippingCost ?? null) === (shippingCost ?? null) &&
    (shipment.currency ?? "USD") === (currency ?? "USD") &&
    shipment.status === status;

  if (nothingChanged) {
    return {
      success: false,
      message: "No changes were made.",
    };
  }

  const readableStatus = status.replaceAll("_", " ");

  // 5. Transaction — all DB writes succeed or none do
  let updatedShipment;
  try {
    updatedShipment = await prisma.$transaction(async (tx) => {
      const updated = await tx.shipment.update({
        where: { id },
        data: {
          senderName,
          senderEmail,
          senderPhone,
          senderAddress,

          receiverName,
          receiverEmail,
          receiverPhone,
          receiverAddress,

          origin,
          destination,
          currentLocation,

          weight,
          service,
          packageType,
          packageDescription,
          pieces,

          expectedDelivery,

          shippingCost,
          currency,

          status,
        },
      });

      // ⭐ NEW: keep ShipmentPayment in sync with the shippingCost.
      // Creates a payment row for old shipments that don't have one yet,
      // and updates the amount for ones that already do.
      // Skipped if the fee is empty, zero, or negative.
      if (shippingCost !== undefined && shippingCost > 0) {
        await tx.shipmentPayment.upsert({
          where: { shipmentId: id },
          create: {
            shipmentId: id,
            amount: shippingCost,
            currency: currency ?? "USD",
            status: "UNPAID",
          },
          update: {
            amount: shippingCost,
            currency: currency ?? "USD",
            // We intentionally do NOT touch status/approvedAt/rejectedAt here.
            // Those belong to the payment approval flow, not the shipment edit.
          },
        });
      }

      await tx.trackingEvent.create({
        data: {
          shipmentId: id,
          status,
          location: currentLocation,
          description,
        },
      });

      await tx.activityLog.create({
        data: {
          shipmentId: id,
          action: "SHIPMENT_UPDATED",
          description: `Shipment updated to ${readableStatus}.`,
        },
      });

      return updated;
    });
  } catch (err) {
    console.error("[updateShipment] DB transaction failed:", err);
    return {
      success: false,
      message: "Failed to update shipment. Please try again.",
    };
  }

  // 6. Email — never let a failure here roll back the DB
  try {
    await sendShipmentStatusEmail({
      email: shipment.receiverEmail,
      name: shipment.receiverName,
      trackingNumber: shipment.trackingNumber,
      status: readableStatus,
      location: currentLocation,
      description,
    });
  } catch (err) {
    console.error("[updateShipment] Status email failed:", err);
  }

  return {
    success: true,
    message: "Shipment updated successfully.",
    shipment: updatedShipment,
  };
}