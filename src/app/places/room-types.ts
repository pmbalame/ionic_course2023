/** Kinds of room and bed a host can choose for an offer (labels: i18n roomType.* / bedType.*). */
export const ROOM_TYPES = ['single', 'double', 'twin', 'triple', 'family', 'suite', 'studio', 'apartment', 'dormitory', 'house'] as const;
export const BED_TYPES = ['single', 'double', 'queen', 'king', 'bunk', 'sofa'] as const;
export type RoomType = typeof ROOM_TYPES[number];
export type BedType = typeof BED_TYPES[number];
