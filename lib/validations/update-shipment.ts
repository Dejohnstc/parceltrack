import { ShipmentStatus } from "@prisma/client";
import { z } from "zod";

export const updateShipmentSchema = z.object({
  /* -------------------------------------------------------------------------- */
  /*                                   Sender                                   */
  /* -------------------------------------------------------------------------- */

  senderName: z
    .string()
    .trim()
    .min(2, "Sender name is required."),

  senderEmail: z
    .string()
    .trim()
    .email("Invalid sender email."),

  senderPhone: z.string().trim().optional(),

  senderAddress: z.string().trim().optional(),

  /* -------------------------------------------------------------------------- */
  /*                                  Receiver                                  */
  /* -------------------------------------------------------------------------- */

  receiverName: z
    .string()
    .trim()
    .min(2, "Receiver name is required."),

  receiverEmail: z
    .string()
    .trim()
    .email("Invalid receiver email."),

  receiverPhone: z.string().trim().optional(),

  receiverAddress: z.string().trim().optional(),

  /* -------------------------------------------------------------------------- */
  /*                                    Route                                   */
  /* -------------------------------------------------------------------------- */

  origin: z.string().trim().min(2, "Origin is required."),

  destination: z.string().trim().min(2, "Destination is required."),

  currentLocation: z
    .string()
    .trim()
    .min(2, "Current location is required.")
    .max(120, "Location is too long."),

  /* -------------------------------------------------------------------------- */
  /*                                   Package                                  */
  /* -------------------------------------------------------------------------- */

  weight: z.coerce
    .number()
    .positive("Weight must be greater than 0."),

  service: z.string().trim().min(2, "Service is required."),

  packageType: z.string().trim().optional(),

  packageDescription: z.string().trim().optional(),

  pieces: z.coerce.number().int().positive().default(1),

  /* -------------------------------------------------------------------------- */
  /*                                  Delivery                                  */
  /* -------------------------------------------------------------------------- */

  expectedDelivery: z.coerce.date().optional(),

  /* -------------------------------------------------------------------------- */
  /*                                  Payment                                   */
  /* -------------------------------------------------------------------------- */

  shippingCost: z.coerce
    .number()
    .positive("Shipping cost must be greater than 0."),

  currency: z.string().default("USD"),

  /* -------------------------------------------------------------------------- */
  /*                              Tracking Update                               */
  /* -------------------------------------------------------------------------- */

  description: z
    .string()
    .trim()
    .min(5, "Tracking description is required.")
    .max(500, "Description is too long."),

  status: z.nativeEnum(ShipmentStatus, {
    message: "Please select a valid shipment status.",
  }),
});

export type UpdateShipmentInput = z.input<typeof updateShipmentSchema>;
export type UpdateShipmentData = z.output<typeof updateShipmentSchema>;