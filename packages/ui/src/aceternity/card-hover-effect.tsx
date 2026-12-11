import { cn } from '../cn';

export interface HoverCardItem {
  title: string;
  description: string;
  href?: string;
}

export function HoverEffect({ items, className }: { items: HoverCardItem[]; className?: string }) {
  return (
    <div className={cn('grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4', className)}>
      {items.map((item) => {
        const inner = (
          <div className="relative h-full w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-md">
            <h3 className="text-lg font-semibold text-slate-900">{item.title}</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">{item.description}</p>
          </div>
        );

        return item.href ? (
          <a key={item.title} href={item.href} className="block h-full">
            {inner}
          </a>
        ) : (
          <div key={item.title} className="h-full">
            {inner}
          </div>
        );
      })}
    </div>
  );
}
