import { Component, HostListener, OnInit, OnDestroy, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ProductGrid } from '../../components/product-grid/product-grid';
import { Cart } from '../../components/cart/cart';
import { Checkout } from '../../components/checkout/checkout';
import { SalesHistory } from '../../components/sales-history/sales-history';
import { AchievementsPanel } from '../../components/achievements-panel/achievements-panel';
import { Achievement, GamificationSummary, SupabaseService } from '../../supabase.service';
import { Cart as CartService } from '../../services/cart';

interface AchievementNotification {
  achievement: GamificationSummary['newlyUnlocked'][number];
  message: string;
  isMajor: boolean;
}

@Component({
  selector: 'app-pos-page',
  imports: [CommonModule, FormsModule, ProductGrid, Cart, Checkout, SalesHistory, AchievementsPanel],
  templateUrl: './pos-page.html',
  styleUrl: './pos-page.css',
})
export class PosPage implements OnInit, OnDestroy {
  private supabaseService = inject(SupabaseService);
  private cartService = inject(CartService);
  private cdr = inject(ChangeDetectorRef);
  private revenueInterval: ReturnType<typeof setInterval> | null = null;
  private notificationTimeout: ReturnType<typeof setTimeout> | null = null;
  private summarySub: Subscription | null = null;
  private summaryRefreshPending = false;
  private cartSub!: Subscription;
  private animationTimeout: ReturnType<typeof setTimeout> | null = null;
  private notificationQueue: AchievementNotification[] = [];
  private saleSub!: Subscription;

  showCreateForm = false;
  editMode = false;
  showCart = false;
  showSalesHistory = false;
  showAchievements = false;
  menuOpen = false;
  dailyRevenue = 0;
  gamificationSummary: GamificationSummary | null = null;
  gamificationError = '';
  achievementNotification: AchievementNotification | null = null;
  readonly confettiPieces = Array.from({ length: 24 }, (_, index) => index);
  cartAnimating = false;
  searchTerm = '';

  ngOnInit() {
    this.loadDailyRevenue();
    this.revenueInterval = setInterval(() => this.loadDailyRevenue(), 30000);
    this.saleSub = this.supabaseService.saleCompleted$.subscribe(() => this.loadDailyRevenue());

    this.cartSub = this.cartService.productAdded$.subscribe(() => {
      // Reset and re-trigger so rapid clicks each fire a fresh animation
      this.cartAnimating = false;
      this.cdr.detectChanges();
      if (this.animationTimeout) clearTimeout(this.animationTimeout);
      setTimeout(() => {
        this.cartAnimating = true;
        this.cdr.detectChanges();
        this.animationTimeout = setTimeout(() => {
          this.cartAnimating = false;
          this.cdr.detectChanges();
        }, 600);
      }, 0);
    });
  }

  ngOnDestroy() {
    if (this.revenueInterval) clearInterval(this.revenueInterval);
    if (this.animationTimeout) clearTimeout(this.animationTimeout);
    if (this.notificationTimeout) clearTimeout(this.notificationTimeout);
    this.summarySub?.unsubscribe();
    this.cartSub?.unsubscribe();
    this.saleSub?.unsubscribe();
  }

  loadDailyRevenue() {
    if (this.summarySub && !this.summarySub.closed) {
      this.summaryRefreshPending = true;
      return;
    }
    this.summarySub = this.supabaseService.getGamificationSummary().subscribe({
      next: (summary) => {
        this.gamificationSummary = summary;
        this.dailyRevenue = summary.metrics.revenue;
        this.gamificationError = '';
        this.notificationQueue.push(...summary.newlyUnlocked.map(achievement => ({
          achievement,
          message: this.getAchievementMessage(achievement),
          isMajor: achievement.category === 'title' || achievement.target >= 50,
        })));
        this.showNextAchievementNotification();
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        console.error('Error loading gamification summary:', error);
        this.gamificationError = 'No se pudieron cargar los logros. Verificá la conexión con la base de datos.';
        this.cdr.detectChanges();
        this.finishSummaryRequest();
      },
      complete: () => this.finishSummaryRequest(),
    });
  }

  private finishSummaryRequest() {
    this.summarySub = null;
    if (!this.summaryRefreshPending) return;
    this.summaryRefreshPending = false;
    this.loadDailyRevenue();
  }

  private getAchievementMessage(achievement: GamificationSummary['newlyUnlocked'][number]): string {
    if (achievement.category === 'title') {
      return `¡Nuevo título desbloqueado: ${achievement.title}!`;
    }

    const messages: Record<Achievement['metric'], string[]> = {
      sales: [
        `¡Excelente! Ya llevás ${achievement.target} ventas hoy.`,
        `¡Racha imparable! Alcanzaste ${achievement.target} ventas.`,
        `¡Gran jornada! Ya son ${achievement.target} ventas. 🎉`,
      ],
      revenue: [
        `¡Gran trabajo! Superaste los ${this.formatCurrency(achievement.target)}.`,
        `¡Tu esfuerzo se nota! Alcanzaste ${this.formatCurrency(achievement.target)} hoy. 💸`,
        `¡Qué día! Ya facturaste ${this.formatCurrency(achievement.target)}. 🚀`,
      ],
      units: [
        `¡${achievement.target} productos vendidos! El negocio no se detiene.`,
        `¡Gran movimiento! Ya vendiste ${achievement.target} unidades. 📦`,
        `¡Excelente trabajo! ${achievement.target} productos encontraron su hogar. ✨`,
      ],
    };
    const options = messages[achievement.metric];
    return options[Math.floor(Math.random() * options.length)];
  }

  private formatCurrency(value: number): string {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
      maximumFractionDigits: 0,
    }).format(value);
  }

  private showNextAchievementNotification() {
    if (this.achievementNotification || this.notificationQueue.length === 0) return;

    this.achievementNotification = this.notificationQueue.shift()!;
    this.cdr.detectChanges();
    this.notificationTimeout = setTimeout(() => {
      this.achievementNotification = null;
      this.notificationTimeout = null;
      this.showNextAchievementNotification();
    }, 5000);
  }

  toggleMenu() {
    this.menuOpen = !this.menuOpen;
  }

  closeMenu() {
    this.menuOpen = false;
  }

  toggleCreateForm() {
    this.showCreateForm = !this.showCreateForm;
  }

  toggleEditMode() {
    this.editMode = !this.editMode;
  }

  toggleCart() {
    this.showCart = !this.showCart;
  }

  closeCart() {
    this.showCart = false;
  }

  toggleSalesHistory() {
    this.showSalesHistory = !this.showSalesHistory;
  }

  toggleAchievements() {
    this.showAchievements = !this.showAchievements;
  }

  closeSalesHistory() {
    this.showSalesHistory = false;
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscapeKey(event: Event) {
    if (this.showCart) {
      this.closeCart();
    }
    if (this.showSalesHistory) {
      this.closeSalesHistory();
    }
    if (this.showAchievements) {
      this.showAchievements = false;
    }
  }

  onSearchChange(event: Event) {
    const input = event.target as HTMLInputElement;
    this.searchTerm = input.value;
  }
}
