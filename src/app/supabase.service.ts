import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { from, Observable, Subject } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';
import { environment } from '../enviroments/enviroment';

export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface Sale {
  id?: number;
  items: CartItem[];
  total: number;
  created_at?: string;
  status?: 'completed' | 'canceled';
}

export type AchievementMetric = 'sales' | 'revenue' | 'units';

export interface Achievement {
  id: string;
  category: 'daily' | 'title';
  metric: AchievementMetric;
  target: number;
  title: string;
  description: string;
  icon: string;
  progress: number;
  unlockedAt: string | null;
}

export interface AchievementHistory {
  date: string;
  achievements: Array<Pick<Achievement, 'id' | 'title' | 'description' | 'icon' | 'metric' | 'target'> & {
    metricValue: number;
    unlockedAt: string;
  }>;
}

export interface GamificationSummary {
  date: string;
  metrics: {
    sales: number;
    revenue: number;
    units: number;
  };
  lifetime: {
    sales: number;
    revenue: number;
    units: number;
  };
  dailyGoals: Achievement[];
  titles: Achievement[];
  history: AchievementHistory[];
  newlyUnlocked: Array<Omit<Achievement, 'progress'> & {
    achievementDate: string | null;
    metricValue: number;
  }>;
}

@Injectable({
  providedIn: 'root'
})
export class SupabaseService {
  private supabase: SupabaseClient;
  private readonly pendingSaleFingerprintKey = 'pipisystem.pending-sale-fingerprint';
  private readonly pendingSaleIdempotencyKey = 'pipisystem.pending-sale-idempotency-key';
  private readonly saleCompletedSubject = new Subject<void>();
  readonly saleCompleted$ = this.saleCompletedSubject.asObservable();

  constructor() {
    this.supabase = createClient(environment.supabaseUrl, environment.supabaseAnonKey);
  }

  get client(): SupabaseClient {
    return this.supabase;
  }

  getProducts(): Observable<Product[]> {
    return from(this.supabase.from('products').select('*')).pipe(map(res => res.data as Product[]));
  }

  createSale(cart: CartItem[]): Observable<number> {
    const total = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
    const cartForRpc = cart.map(item => ({ productId: item.product.id, quantity: item.quantity }));
    const fingerprint = JSON.stringify(cart.map(item => ({
      productId: item.product.id,
      price: item.product.price,
      quantity: item.quantity,
    })));
    const idempotencyKey = this.getSaleIdempotencyKey(fingerprint);
    return from(this.supabase.rpc('process_sale', {
      cart_items: cartForRpc,
      total,
      p_idempotency_key: idempotencyKey
    })).pipe(
      map(res => {
        if (res.error) throw res.error;
        return res.data as number;
      }),
      tap(() => {
        this.clearSaleIdempotencyKey(idempotencyKey);
        this.saleCompletedSubject.next();
      })
    );
  }

  getGamificationSummary(): Observable<GamificationSummary> {
    return from(this.supabase.rpc('get_gamification_summary')).pipe(
      map(res => {
        if (res.error) throw res.error;
        return res.data as GamificationSummary;
      })
    );
  }

  private getSaleIdempotencyKey(fingerprint: string): string {
    const previousFingerprint = sessionStorage.getItem(this.pendingSaleFingerprintKey);
    const previousKey = sessionStorage.getItem(this.pendingSaleIdempotencyKey);
    if (previousFingerprint === fingerprint && previousKey) return previousKey;

    const idempotencyKey = this.createIdempotencyKey();
    sessionStorage.setItem(this.pendingSaleFingerprintKey, fingerprint);
    sessionStorage.setItem(this.pendingSaleIdempotencyKey, idempotencyKey);
    return idempotencyKey;
  }

  private createIdempotencyKey(): string {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
      const random = Math.floor(Math.random() * 16);
      return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
    });
  }

  private clearSaleIdempotencyKey(idempotencyKey: string) {
    if (sessionStorage.getItem(this.pendingSaleIdempotencyKey) !== idempotencyKey) return;
    sessionStorage.removeItem(this.pendingSaleFingerprintKey);
    sessionStorage.removeItem(this.pendingSaleIdempotencyKey);
  }

  createProduct(product: Omit<Product, 'id'>): Observable<Product> {
    return from(this.supabase.from('products').insert(product).select().single()).pipe(map(res => res.data as Product));
  }

  updateProduct(id: string, product: Omit<Product, 'id'>): Observable<Product> {
    return from(this.supabase.from('products').update(product).eq('id', id).select().single()).pipe(map(res => res.data as Product));
  }

  deleteProduct(id: string): Observable<any> {
    return from(this.supabase.from('products').delete().eq('id', id)).pipe(map(res => res.data));
  }

  getSalesHistory(): Observable<Sale[]> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    return from(this.supabase.from('sales').select('*').eq('status', 'completed').gte('created_at', since).order('created_at', { ascending: false })).pipe(
      map(res => {
        const sales = res.data as any[];
        return sales.map(sale => ({
          ...sale,
          items: sale.items.map((item: any) => ({
            product: { id: item.productId, name: '', price: 0, stock: 0 }, // Placeholder, will be populated
            quantity: item.quantity
          }))
        }));
      }),
      switchMap(sales => {
        const productIds = new Set<string>();
        sales.forEach(sale => {
          sale.items.forEach((item: any) => {
            productIds.add(item.product.id);
          });
        });

        if (productIds.size === 0) {
          return from(Promise.resolve(sales));
        }

        // Fetch all products in one query
        return from(this.supabase.from('products').select('*').in('id', Array.from(productIds))).pipe(
          map(productsRes => {
            const productsMap = new Map((productsRes.data || []).map((p: any) => [p.id, p]));

            // Populate product data
            return sales.map(sale => ({
              ...sale,
              items: sale.items.map((item: any) => ({
                ...item,
                product: productsMap.get(item.product.id) || { id: item.product.id, name: 'Producto no encontrado', price: 0, stock: 0 }
              }))
            }));
          })
        );
      })
    );
  }
}
