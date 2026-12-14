import { ShipmentStatus } from "@prisma/client";
import { z } from "zod";

export const updateShipmentStatusSchema = z.object({
  status: z.nativeEnum(ShipmentStatus, {
    message: "Please select a valid shipment status.",
  }),

  currentLocation: z
    .string()
    .trim()
    .min(2, "Current location is required.")
    .max(120),

  description: z
    .string()
    .trim()
    .min(5, "Tracking description is required.")
    .max(500),
});

export type UpdateShipmentStatusInput = z.infer<
  typeof updateShipmentStatusSchema
>;