# Showcase page

A development and QA page at `/design-system` that renders the installed components in the design system's look. Build it from the components that were actually installed (names and props come from the generated files in `components/ui`; read one if unsure). Keep it out of the production navigation. Check it in light and dark, at 375px and desktop width, and tab through it.

## React skeleton

```tsx
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

export function DesignSystemPage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-10 p-6">
      <h1 className="text-h1 text-text-strong">Design system</h1>

      <section className="flex flex-col gap-4">
        <h2 className="text-h3 text-text-strong">Buttons</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Delete</Button>
          <Button disabled>Disabled</Button>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" placeholder="Website redesign" />
        </div>
        <div className="flex items-center gap-3">
          <Switch id="notify" />
          <Label htmlFor="notify">Email notifications</Label>
        </div>
      </section>

      <section className="flex flex-wrap items-center gap-3">
        <Badge>New</Badge>
        <Badge variant="secondary">Draft</Badge>
        <Badge variant="outline">Archived</Badge>
        <Badge variant="destructive">Failed</Badge>
      </section>

      <Alert>
        <AlertTitle>Heads up</AlertTitle>
        <AlertDescription>Scheduled maintenance on Sunday.</AlertDescription>
      </Alert>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="tasks">Tasks</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <Card>
            <CardHeader>
              <CardTitle>Website redesign</CardTitle>
              <CardDescription>Updated 2 days ago</CardDescription>
            </CardHeader>
            <CardContent>18 of 24 tasks done.</CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="tasks">Task list goes here.</TabsContent>
      </Tabs>

      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline">Open dialog</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this project?</DialogTitle>
            <DialogDescription>All tasks and files in it will be removed.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </main>
  );
}
```

`asChild` is the Radix base; with the Base UI or Aria bases the trigger API differs, so read the generated `dialog.tsx`. Mount the route (React Router `path: '/design-system'`, Next `src/app/design-system/page.tsx` exporting the component as default).

## Vue skeleton

Import the equivalent folders (`@/components/ui/button`, `.../card`, ...) in a `<script setup lang="ts">` page and compose them the same way; read a generated `index.ts` in each folder for the exported names (for example `Card, CardHeader, CardTitle, CardContent`, `Dialog, DialogContent, DialogTrigger`). Route: `{ path: '/design-system', component: () => import('@/pages/DesignSystemPage.vue') }`.

Add sections for whatever else matters to the product (Select, Table, Form, Sheet, Dropdown Menu, Sonner toasts). Type check and build the page; it fails fast if a component name or prop is wrong.
