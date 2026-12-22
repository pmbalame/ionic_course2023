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
    public currency: string = "MZN"
  ) {}
}
