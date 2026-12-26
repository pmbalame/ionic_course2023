export class Booking {
  constructor(
    public id: string,
    public placeId: string,
    public userId: string,
    public placeTitle: string,
    public placeImage: string,
    public firstName: string,
    public lastName: string,
    public guestNumber: number,
    public bookedFrom: Date,
    public bookedTo: Date,
    // 'unpaid' | 'pending' | 'awaiting' (paid outside the app, host to confirm) | 'paid' | 'failed'. Only the server can set 'paid' (see the Firebase rules).
    public paymentStatus: string = 'unpaid',
    public includeMeals: boolean = false,
    public includeEvents: boolean = false,
    public includeHistoricTours: boolean = false,
    // How many of the guests are men, women and children (guestNumber is the total).
    public guestsMen: number = 0,
    public guestsWomen: number = 0,
    public guestsChildren: number = 0,
    /** Entity (provider) of the booked place. */
    public entityId: string = '',
    /** Discount applied (premium / raffle prize), in percent. */
    public discountPercent: number = 0,
    /** Set by the server when the booking went over a free-plan yearly limit ('limit-client' | 'limit-entity'). */
    public blocked: string = '',
    /** Currency of the booked place (ISO code). */
    public currency: string = 'MZN',
    /** Paid outside the app ('cash' | 'mpesa' | 'bank'...): the customer said so, the host confirms. */
    public manualMethod: string = ''
  ) {}
}
