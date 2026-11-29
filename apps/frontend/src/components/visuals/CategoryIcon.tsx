import {
  Activity,
  BookOpen,
  Briefcase,
  Code2,
  ShieldCheck,
  type LucideProps,
} from 'lucide-react';
import type { GrowthCategory } from '@/types/domain';

export function CategoryIcon({
  category,
  ...props
}: { category: GrowthCategory } & LucideProps) {
  switch (category) {
    case 'body':
      return <Activity {...props} />;
    case 'english':
      return <BookOpen {...props} />;
    case 'coding':
      return <Code2 {...props} />;
    case 'sales':
      return <Briefcase {...props} />;
    case 'discipline':
      return <ShieldCheck {...props} />;
  }
}
