import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon, CanvasIcon, File01Icon, Search01Icon, Shapes01Icon } from '@hugeicons/core-free-icons';
import { Badge } from '@/platform/systems/studio/components/badge';
import { Button } from '@/platform/systems/studio/components/button';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/platform/systems/studio/components/input-group';
import { Tabs, TabsList, TabsTrigger } from '@/platform/systems/studio/components/tabs';

// Studio's own system on its card in Systems: a corner of the interface it builds.
const rows = [
  { icon: File01Icon, name: 'Sign in', kind: 'View' },
  { icon: CanvasIcon, name: 'First run', kind: 'Canvas' },
  { icon: Shapes01Icon, name: 'How it connects', kind: 'Diagram' },
];

export default function Cover() {
  return (
    <div className='flex h-full flex-col gap-4 bg-muted/50 p-7'>
      <Tabs defaultValue='all'>
        <TabsList>
          <TabsTrigger value='all'>All</TabsTrigger>
          <TabsTrigger value='views'>Views</TabsTrigger>
          <TabsTrigger value='documents'>Documents</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className='flex items-center gap-2'>
        <InputGroup className='flex-1 bg-background'>
          <InputGroupAddon>
            <HugeiconsIcon icon={Search01Icon} />
          </InputGroupAddon>
          <InputGroupInput placeholder='Search' />
        </InputGroup>
        <Button>
          <HugeiconsIcon icon={Add01Icon} />
          New
        </Button>
      </div>
      <div className='flex-1 divide-y divide-border rounded-xl border border-border bg-background'>
        {rows.map(({ icon, name, kind }) => (
          <div key={name} className='flex h-1/3 items-center gap-3 px-4 text-sm'>
            <HugeiconsIcon icon={icon} size={16} className='text-muted-foreground' />
            <span className='flex-1 font-medium'>{name}</span>
            <Badge variant='secondary'>{kind}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
}
