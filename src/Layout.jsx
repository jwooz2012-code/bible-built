import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, Calendar, BarChart3, User, Users, Zap } from 'lucide-react';
import { ThemeProvider } from '@/components/ThemeProvider';
import { Toaster } from 'sonner';
import { motion } from 'framer-motion';
import CelebrationRenderer from '@/components/celebration/CelebrationRenderer';
import ChristmasLights from '@/components/holiday/ChristmasLights';
import { useAuth } from '@/lib/AuthContext';
import { useNotifications } from '@/components/notifications/useNotifications';
import { useOneSignalLink } from '@/components/notifications/useOneSignalLink';

export default function Layout({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;
  const { user } = useAuth();
  const { unreadCount } = useNotifications(user?.id);
  useOneSignalLink(user?.id); // so daily reminders reach this phone

  useEffect(() => {
    if (location.pathname === "/") {
      navigate("/home", { replace: true });
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const navItems = [
    { name: 'Home',     icon: Home,      path: '/home'     },
    { name: 'Calendar', icon: Calendar,  path: '/calendar' },
    { name: 'Friends',  icon: Users,     path: '/social'   },
    { name: 'Treasury', icon: Zap,       path: '/treasury' },
    { name: 'Stats',    icon: BarChart3, path: '/stats'    },
    { name: 'Profile',  icon: User,      path: '/profile'  },
  ];
  // One green for the tab you're on, a readable grey for the rest.
  const activeColor = 'text-green-600 dark:text-green-400';
  const idleColor = 'text-zinc-500 dark:text-zinc-400';

  return (
    <ThemeProvider>
      <div className="min-h-screen bg-background" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 56px)' }}>
        <motion.div
          key={currentPath}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
        >
          {children}
        </motion.div>
      </div>

      <nav
        className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-xl border-t border-border z-[60]"
        style={{
          paddingBottom: 'var(--sab)',
          paddingLeft: 'var(--sal)',
          paddingRight: 'var(--sar)',
        }}
      >
        <ChristmasLights />
        <div className="max-w-lg mx-auto flex justify-around items-center h-20 px-2">
          {navItems.map((item) => {
            const isActive =
              currentPath === item.path ||
              (item.path === '/home' && (currentPath === '/' || currentPath === '/home'));

            return (
              <button
                key={item.name}
                onClick={() => {
                  if (item.path === '/home') {
                    window.dispatchEvent(new Event('biblebuilt:homeTap'));
                    if (currentPath !== '/home') {
                      navigate('/home', { replace: true });
                    }
                  } else {
                    navigate(item.path);
                  }
                }}
                className="flex flex-col items-center justify-center gap-1 relative px-1 min-w-[44px] min-h-[44px]"
                aria-label={item.path === '/social' && unreadCount > 0 ? `${item.name}, ${unreadCount} unread` : item.name}
              >
                <item.icon
                  className={`w-6 h-6 transition-all duration-200 ${
                    isActive ? `${activeColor} stroke-[2.2]` : `${idleColor} stroke-[1.75]`
                  }`}
                />
                {item.path === '/social' && unreadCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 right-0 min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                    style={{ background: '#EF4444', boxShadow: '0 0 0 2px hsl(var(--card))' }}
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
                <span
                  className={`text-[11px] leading-none transition-all duration-200 ${
                    isActive ? `${activeColor} font-semibold` : `${idleColor} font-medium`
                  }`}
                >
                  {item.name}
                </span>

                {/* Indicator bar at top of nav */}
                {isActive && (
                  <div className={`absolute -top-px left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-green-600 dark:bg-green-400`} />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <CelebrationRenderer />
      <Toaster
        position="bottom-center"
        expand={false}
        closeButton={false}
        toastOptions={{
          duration: 1600,
          style: { pointerEvents: 'auto' },
        }}
        style={{ zIndex: 9999 }}
      />
    </ThemeProvider>
  );
}
