import { Injectable } from '@angular/core';
export interface MenuItem {
  id: string; name: string; source: 'hotel' | 'restaurant';
  price: number; kcal: number; sodium: number; sugar: number;
  gi: string; city: string; safe?: boolean;
  flags: { diabetic?: boolean; glutenFree?: boolean; lowSodium?: boolean; vegetarian?: boolean; halal?: boolean; };
}
export interface MealSlot {
  date: string; slot: 'breakfast' | 'lunch' | 'dinner';
  menuItemId: string; menuItemName: string;
  source: 'hotel' | 'restaurant'; price: number; healthFlags: string[];
}
const MENU: MenuItem[] = [
  { id:'m1', name:'Papas de aveia com fruta', source:'hotel', price:250, kcal:280, sodium:90, sugar:8, gi:'Low', city:'Maputo', flags:{ diabetic:true, glutenFree:true, lowSodium:true, vegetarian:true } },
  { id:'m2', name:'Torrada sem gluten + abacate', source:'hotel', price:300, kcal:320, sodium:120, sugar:4, gi:'Low', city:'Maputo', flags:{ glutenFree:true, lowSodium:true, vegetarian:true } },
  { id:'m3', name:'Salada de frutas frescas', source:'restaurant', price:200, kcal:180, sodium:10, sugar:22, gi:'Medium', city:'Maputo', flags:{ diabetic:true, glutenFree:true, lowSodium:true, vegetarian:true } },
  { id:'m4', name:'Bowl de quinoa com legumes', source:'restaurant', price:450, kcal:420, sodium:180, sugar:6, gi:'Low', city:'Maputo', flags:{ diabetic:true, glutenFree:true, lowSodium:true, vegetarian:true } },
  { id:'m5', name:'Sopa de lentilhas e espinafres', source:'hotel', price:350, kcal:310, sodium:220, sugar:5, gi:'Low', city:'Maputo', flags:{ diabetic:true, glutenFree:true, lowSodium:true, vegetarian:true } },
  { id:'m6', name:'Tilapia assada com legumes', source:'hotel', price:550, kcal:390, sodium:160, sugar:4, gi:'Low', city:'Maputo', flags:{ diabetic:true, glutenFree:true, lowSodium:true } },
  { id:'m7', name:'Tofu salteado com arroz castanho', source:'restaurant', price:500, kcal:440, sodium:200, sugar:7, gi:'Low', city:'Maputo', flags:{ diabetic:true, glutenFree:true, lowSodium:true, vegetarian:true } },
  { id:'m8', name:'Ensopado de feijao e batata-doce', source:'hotel', price:420, kcal:380, sodium:190, sugar:10, gi:'Medium', city:'Maputo', flags:{ diabetic:true, glutenFree:true, vegetarian:true } },
];
@Injectable({ providedIn: 'root' })
export class MealOrderService {
  isItemSafe(item: MenuItem, flags: Record<string, boolean>): boolean {
    for (const key of Object.keys(flags)) {
      if (flags[key] && !(item.flags as Record<string, boolean | undefined>)[key]) { return false; }
    }
    return true;
  }
  async getAllMenuItems(city: string): Promise<MenuItem[]> {
    return MENU.filter(i => i.city === city || city === 'Maputo');
  }
  async confirmOrders(selections: MealSlot[], reservationId: string, guestName: string, roomNumber: string, hotelId: string): Promise<void> {
    const existing = JSON.parse(localStorage.getItem('sd_meal_orders') || '[]');
    const orders = selections.map(sel => ({ ...sel, reservationId, guestName, roomNumber, hotelId, status:'pending', createdAt: new Date().toISOString() }));
    localStorage.setItem('sd_meal_orders', JSON.stringify([...existing, ...orders]));
  }
  buildDayGrid(checkIn: Date, checkOut: Date): string[] {
    const days: string[] = [];
    const cur = new Date(checkIn);
    while (cur < checkOut) { days.push(cur.toISOString().split('T')[0]); cur.setDate(cur.getDate() + 1); }
    return days;
  }
  calculateTotal(selections: MealSlot[]): number {
    return selections.reduce((s, sel) => s + sel.price, 0);
  }
}
