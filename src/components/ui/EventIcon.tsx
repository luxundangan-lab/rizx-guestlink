import { Calendar, Gift, Heart, Mail, Sparkles, Users } from "lucide-react";

export function EventCategoryIcon({
  icon,
  className = "h-5 w-5",
}: {
  icon: string;
  className?: string;
}) {
  switch (icon) {
    case "calendar":
      return <Calendar className={className} />;
    case "users":
      return <Users className={className} />;
    case "gift":
      return <Gift className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "mail":
      return <Mail className={className} />;
    case "heart":
    default:
      return <Heart className={className} />;
  }
}

export function getEventIconTone(icon: string): string {
  switch (icon) {
    case "users":
      return "bg-sky-50 text-sky-600 border-sky-100";
    case "calendar":
      return "bg-teal-50 text-teal-600 border-teal-100";
    case "gift":
      return "bg-amber-50 text-amber-600 border-amber-100";
    case "sparkles":
      return "bg-violet-50 text-violet-600 border-violet-100";
    case "mail":
      return "bg-emerald-50 text-emerald-600 border-emerald-100";
    case "heart":
    default:
      return "bg-rose-50 text-rose-600 border-rose-100";
  }
}

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm shadow-teal-600/20">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="text-sm font-extrabold tracking-tight text-slate-900">
            RIZX <span className="text-teal-600">GUESTLINK</span>
          </div>
          <div className="text-[11px] font-medium text-slate-500">WA Invitation Hub</div>
        </div>
      )}
    </div>
  );
}
