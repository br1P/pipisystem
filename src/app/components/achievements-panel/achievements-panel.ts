import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { Achievement, GamificationSummary } from '../../supabase.service';

@Component({
  selector: 'app-achievements-panel',
  imports: [CommonModule],
  templateUrl: './achievements-panel.html',
  styleUrl: './achievements-panel.css',
})
export class AchievementsPanel {
  @Input({ required: true }) summary!: GamificationSummary;

  progressPercent(achievement: Achievement): number {
    return Math.min(100, (achievement.progress / achievement.target) * 100);
  }

  isUnlocked(achievement: Achievement): boolean {
    return Boolean(achievement.unlockedAt) || achievement.progress >= achievement.target;
  }

  formatMetric(metric: Achievement['metric'], value: number): string {
    if (metric === 'revenue') {
      return new Intl.NumberFormat('es-AR', {
        style: 'currency',
        currency: 'ARS',
        maximumFractionDigits: 0,
      }).format(value);
    }

    return new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(value);
  }

  formatDate(date: string): string {
    return new Intl.DateTimeFormat('es-AR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'America/Argentina/Buenos_Aires',
    }).format(new Date(`${date}T12:00:00Z`));
  }

  unlockedDailyCount(): number {
    return this.summary.dailyGoals.filter(goal => this.isUnlocked(goal)).length;
  }

  unlockedTitleCount(): number {
    return this.summary.titles.filter(title => this.isUnlocked(title)).length;
  }
}
