import type { Slot } from "../slot/slot.interface.js";

// Patient identity, price and payment status always come from the server.
export interface BookingInput extends Pick<Slot, "start" | "mode"> {
  doctorId: string;
  symptoms: string;
}
