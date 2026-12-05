import React from 'react';
import { useHolidayDecor } from '@/components/holiday/holidaySeason';

// Personal greeting at the top of Home: time of day, the reader's first name,
// and a short line that follows their streak.

export function greetingFor(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function streakLine({ readToday, currentStreak }) {
  if (readToday) {
    return currentStreak > 1 ? `You've read today. ${currentStreak} days and counting.` : "You've read today. Well done.";
  }
  if (currentStreak > 0) {
    return `Keep your ${currentStreak}-day streak going.`;
  }
  return 'A great day to open your Bible.';
}

export default function HomeGreeting({ user, readToday, currentStreak }) {
  const { showDecor } = useHolidayDecor();
  const now = new Date();
  const name = user?.displayName || user?.full_name?.split(' ')[0] || '';
  const isChristmasDay = showDecor && now.getMonth() === 11 && now.getDate() === 25;
  const hello = isChristmasDay ? 'Merry Christmas' : greetingFor(now);

  return (
    <div className="mb-5" data-home-greeting>
      <p className="text-2xl font-bold text-foreground tracking-tight">
        {hello}{name ? `, ${name}` : ''}
      </p>
      <p className="text-sm text-muted-foreground mt-0.5">{streakLine({ readToday, currentStreak })}</p>
    </div>
  );
}
