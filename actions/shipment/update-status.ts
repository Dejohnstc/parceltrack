"use server";

import { ShipmentStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { updateShipmentStatus } from "@/services/shipment/updateShipmentStatus";

export async function updateShipmentStatusAction(
  shipmentId: string,
  status: ShipmentStatus,
  location: string,
  description: string
) {
  const result = await updateShipmentStatus(shipmentId, {
    status,
    currentLocation: location,
    description,
  });

  if (!result.success) {
    return result;
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/shipments");
  revalidatePath(`/dashboard/shipments/${shipmentId}`);

  return result;
}