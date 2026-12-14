import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";
import { updateShipmentStatusSchema } from "@/lib/validations/update-shipment-status";
import { sendShipmentStatusEmail } from "@/services/email/sendShipmentStatusEmail";

export async function updateShipmentStatus(
  id: string,
  data: unknown
) {
  console.log("[STATUS UPDATE] Started:", id);

  // 1. Authorization
  await requireAdmin();

  console.log("[STATUS UPDATE] Admin authorized");

  // 2. Validation
  const parsed = updateShipmentStatusSchema.safeParse(data);

  if (!parsed.success) {
    console.error(
      "[STATUS UPDATE] Validation failed:",
      parsed.error.flatten()
    );

    return {
      success: false,
      message: "Validation failed.",
      errors: parsed.error.flatten(),
    };
  }

  const { status, currentLocation, description } = parsed.data;

  console.log("[STATUS UPDATE] Validated data:", {
    id,
    status,
    currentLocation,
    description,
  });

  // 3. Find shipment
  const shipment = await prisma.shipment.findUnique({
    where: { id },
  });

  if (!shipment) {
    console.error("[STATUS UPDATE] Shipment not found:", id);

    return {
      success: false,
      message: "Shipment not found.",
    };
  }

  console.log("[STATUS UPDATE] Existing shipment:", {
    id: shipment.id,
    status: shipment.status,
    currentLocation: shipment.currentLocation,
  });

  const readableStatus = status.replaceAll("_", " ");

  try {
    // 4. Database transaction
    const updatedShipment = await prisma.$transaction(async (tx) => {
      const updated = await tx.shipment.update({
        where: { id },
        data: {
          status,
          currentLocation,
        },
      });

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
          action: "SHIPMENT_STATUS_UPDATED",
          description: `Shipment updated to ${readableStatus}.`,
        },
      });

      return updated;
    });

    console.log("[STATUS UPDATE] Transaction completed:", {
      id: updatedShipment.id,
      status: updatedShipment.status,
      currentLocation: updatedShipment.currentLocation,
    });

    // 5. Verify the persisted database record
    const verifiedShipment = await prisma.shipment.findUnique({
      where: { id },
    });

    console.log("[STATUS UPDATE] Database verification:", {
      status: verifiedShipment?.status,
      currentLocation: verifiedShipment?.currentLocation,
    });

    if (
      !verifiedShipment ||
      verifiedShipment.status !== status ||
      verifiedShipment.currentLocation !== currentLocation
    ) {
      console.error("[STATUS UPDATE] Database verification failed");

      return {
        success: false,
        message: "Shipment update could not be verified.",
      };
    }

    // 6. Send notification email
    try {
      await sendShipmentStatusEmail({
        email: shipment.receiverEmail,
        name: shipment.receiverName,
        trackingNumber: shipment.trackingNumber,
        status: readableStatus,
        location: currentLocation,
        description,
      });
    } catch (error) {
      console.error("[STATUS UPDATE] Email failed:", error);
    }

    return {
      success: true,
      message: "Shipment status updated successfully.",
      shipment: verifiedShipment,
    };

  } catch (error) {
    console.error("[STATUS UPDATE] DATABASE ERROR:", error);

    return {
      success: false,
      message: "Failed to update shipment status.",
    };
  }
}