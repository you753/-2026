import { useLocation } from 'wouter';
import MainTopNav from './MainTopNav';
import TopBar from './TopBar';
import NotificationBar from '../NotificationBar';
interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-background text-foreground" dir="rtl">
      <TopBar />
      
      <MainTopNav />
      
      <main className="p-6 bg-background min-h-screen">
        <div className="max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
