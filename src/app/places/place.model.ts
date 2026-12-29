import { PlaceLocation } from "./location.model";

export class Place {
  constructor(
    public id: string | never,
    public title: string,
    public description: string,
    public imageUrl: string,
    public price: number,
    public availableFrom: Date,
    public availableTo: Date,
    public userId: string,
    public location: PlaceLocation,
    public rentalType: "short_stay" | "long_term" = "short_stay",
    /** Entity (tenant) that publishes this place. Empty on places created before Stay+ SaaS. */
    public entityId: string = "",
    /** Currency of the price (ISO code). */
    public currency: string = "MZN",
    /** Rooms and beds the host has (0 = not controlled). */
    public rooms: number = 0,
    public beds: number = 0,
    /** Short number to book by SMS / USSD (given by the server). */
    public smsCode: string = "",
    /** Kind of room and of bed (see room-types.ts); '' = not said. */
    public roomType: string = "",
    public bedType: string = "",
    /** Public summary of the menu's diets (diet.ts): {"diabetic+lowSodium": 3, "none": 2}. */
    public diets: Record<string, number> = {}
  ) {}
}
