// App UI command menu (shadcn's Command, on cmdk + Base UI Dialog, and Base UI Drawer for phones). Renders into
// document.body, in the app UI look.
import * as React from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import { Drawer as DrawerPrimitive } from '@base-ui/react/drawer';
import { cn } from '#studio/runtime';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/platform/systems/studio/components/dialog';
import { InputGroup, InputGroupAddon } from '@/platform/systems/studio/components/input-group';
import { HugeiconsIcon } from '@hugeicons/react';
import { Search01Icon, Tick02Icon } from '@hugeicons/core-free-icons';

function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot='command'
      className={cn(
        'flex size-full flex-col overflow-hidden rounded-xl! bg-popover p-1 text-popover-foreground',
        className,
      )}
      {...props}
    />
  );
}

function CommandDialog({
  title = 'Command Palette',
  description = 'Search for a command to run...',
  children,
  className,
  showCloseButton = false,
  finalFocus,
  ...props
}: Omit<React.ComponentProps<typeof Dialog>, 'children'> & {
  title?: string;
  description?: string;
  className?: string;
  showCloseButton?: boolean;
  finalFocus?: React.ComponentProps<typeof DialogContent>['finalFocus'];
  children: React.ReactNode;
}) {
  return (
    <Dialog {...props}>
      <DialogHeader className='sr-only'>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogContent
        className={cn('top-1/3 translate-y-0 overflow-hidden rounded-xl! p-0', className)}
        showCloseButton={showCloseButton}
        finalFocus={finalFocus}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

// The command menu for phones: a bottom sheet instead of a dialog. A centred dialog doesn't know about the on-screen
// keyboard, which covers its list, and iOS moves the page around to show the focused field. Base UI's Drawer with its
// VirtualKeyboardProvider handles both: the sheet stays put, and the list (CommandList, which renders inside
// Drawer.Content here) scrolls clear of the keyboard. Swipe down or tap outside to close.
const DrawerListContext = React.createContext(false);

function CommandDrawer({
  title = 'Command Palette',
  description = 'Search for a command to run...',
  children,
  className,
  finalFocus,
  ...props
}: Omit<DrawerPrimitive.Root.Props, 'children'> & {
  title?: string;
  description?: string;
  className?: string;
  finalFocus?: DrawerPrimitive.Popup.Props['finalFocus'];
  children: React.ReactNode;
}) {
  const popup = React.useRef<HTMLDivElement>(null);
  return (
    <DrawerPrimitive.Root {...props}>
      <DrawerPrimitive.VirtualKeyboardProvider>
        <DrawerPrimitive.Portal>
          <DrawerPrimitive.Backdrop className='fixed inset-0 z-50 bg-black/10 transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs' />
          <DrawerPrimitive.Viewport className='fixed inset-0 z-50 flex touch-none items-end justify-center'>
            <DrawerPrimitive.Popup
              data-slot='command-drawer'
              // On a touch screen the sheet opens without focusing the field: iOS won't raise the keyboard for a focus it
              // didn't see you ask for, so the keyboard comes up when you tap the field to type. With a mouse or keyboard
              // (a narrow desktop window), the field is focused as in the dialog.
              ref={popup}
              initialFocus={() => (matchMedia('(pointer: coarse)').matches ? popup.current : true)}
              finalFocus={finalFocus}
              className={cn(
                'flex h-[calc(100%-3rem)] w-full touch-none flex-col overflow-hidden rounded-t-xl bg-popover pt-2 text-popover-foreground ring-1 ring-foreground/10 outline-none [transform:translateY(var(--drawer-swipe-movement-y))] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)] data-swiping:select-none motion-reduce:transition-none',
                className,
              )}
            >
              <div aria-hidden className='mx-auto mb-1 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30' />
              <DrawerPrimitive.Title className='sr-only'>{title}</DrawerPrimitive.Title>
              <DrawerPrimitive.Description className='sr-only'>{description}</DrawerPrimitive.Description>
              <DrawerListContext.Provider value>{children}</DrawerListContext.Provider>
            </DrawerPrimitive.Popup>
          </DrawerPrimitive.Viewport>
        </DrawerPrimitive.Portal>
      </DrawerPrimitive.VirtualKeyboardProvider>
    </DrawerPrimitive.Root>
  );
}

function CommandInput({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div data-slot='command-input-wrapper' className='p-1 pb-0'>
      <InputGroup className='h-8! rounded-lg! border-input/30 bg-input/30 shadow-none! *:data-[slot=input-group-addon]:pl-2!'>
        <CommandPrimitive.Input
          data-slot='command-input'
          className={cn(
            // 16px on phones, where iOS Safari zooms into any smaller text field it focuses; 14px from md up, as
            // the Input component does.
            'w-full text-base outline-hidden disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
            className,
          )}
          {...props}
        />
        <InputGroupAddon>
          <HugeiconsIcon icon={Search01Icon} className='size-4 shrink-0 opacity-50' />
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}

function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) {
  // In the phone sheet the list fills it and scrolls inside Drawer.Content, padded clear of the keyboard and the home
  // indicator. It scrolls up and down only: CommandSeparator's -mx-1 reaches past the list's edges, which the dialog
  // hides the same way.
  if (React.useContext(DrawerListContext)) {
    return (
      <DrawerPrimitive.Content className='min-h-0 flex-1 touch-auto overflow-x-hidden overflow-y-auto overscroll-contain pb-[calc(env(safe-area-inset-bottom,0px)+var(--drawer-keyboard-inset,0px))]'>
        <CommandPrimitive.List
          data-slot='command-list'
          className={cn('scroll-py-1 outline-none', className)}
          {...props}
        />
      </DrawerPrimitive.Content>
    );
  }
  return (
    <CommandPrimitive.List
      data-slot='command-list'
      className={cn(
        'no-scrollbar max-h-64 scroll-py-1 overflow-x-hidden overflow-y-auto overscroll-contain outline-none',
        className,
      )}
      {...props}
    />
  );
}

function CommandEmpty({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot='command-empty'
      className={cn('py-6 text-center text-sm', className)}
      {...props}
    />
  );
}

function CommandGroup({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot='command-group'
      className={cn(
        'overflow-hidden p-1 text-foreground **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

function CommandSeparator({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot='command-separator'
      // Two dividers together (a group between them drew nothing) draw as one.
      className={cn('-mx-1 h-px bg-border [[data-slot=command-separator]+&]:hidden', className)}
      {...props}
    />
  );
}

function CommandItem({ className, children, ...props }: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot='command-item'
      className={cn(
        "group/command-item relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none in-data-[slot=dialog-content]:rounded-lg! data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-selected:bg-muted data-selected:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-selected:*:[svg]:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
      <HugeiconsIcon
        icon={Tick02Icon}
        className='ml-auto group-not-data-[checked=true]/command-item:hidden group-has-data-[slot=command-shortcut]/command-item:hidden'
      />
    </CommandPrimitive.Item>
  );
}

function CommandShortcut({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot='command-shortcut'
      className={cn(
        'ml-auto text-xs tracking-widest text-muted-foreground group-data-selected/command-item:text-foreground',
        className,
      )}
      {...props}
    />
  );
}

export {
  Command,
  CommandDialog,
  CommandDrawer,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
};
