import { Bell } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';

export function NotificationBannerCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Bell className="h-5 w-5 text-[var(--accent-warm)]" aria-hidden="true" />
          <span>Privacy-Safe Notifications</span>
        </CardTitle>
        <CardDescription>
          Push notifications never expose private care notes on locked screens.
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-[var(--text-secondary)]">
        Example alert payload: <em>&ldquo;Your care plan has an update.&rdquo;</em> Details load
        only after verified authentication.
      </CardContent>
    </Card>
  );
}
