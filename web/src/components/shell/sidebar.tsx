"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { ChevronRightIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { roleFromMetadata } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { CommandMenu } from "./command-menu";
import { isActiveRoute, navForRole, type NavGroup } from "./nav";
import { UserCard } from "./user-card";

/** Fixed 208px navigation column: role-dependent groups, ⌘K search and the user card at the bottom. */
export function Sidebar() {
  const pathname = usePathname();
  const { user, isLoaded } = useUser();
  const groups = isLoaded ? navForRole(roleFromMetadata(user?.publicMetadata)) : null;

  return (
    <nav
      aria-label="Hauptnavigation"
      className="sticky top-0 flex h-screen w-[208px] shrink-0 flex-col border-r border-border bg-card px-2.5 py-3"
    >
      <Link
        href="/"
        className="mb-2 flex items-center gap-2 rounded-lg px-2 py-1 font-semibold focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span aria-hidden className="size-6 rounded-md bg-primary" />
        SVBL Planung
      </Link>

      <div className="-mx-2.5 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 scrollbar-sleek">
        {groups ? (
          groups.map((group) => <SidebarGroup key={group.title} group={group} pathname={pathname} />)
        ) : (
          <div className="flex flex-col gap-1.5 px-2 pt-2" aria-hidden>
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-full" />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-border pt-3">
        {groups ? <CommandMenu groups={groups} /> : null}
        <UserCard />
      </div>
    </nav>
  );
}

function SidebarGroup({ group, pathname }: { group: NavGroup; pathname: string }) {
  const containsActive = group.items.some((item) => isActiveRoute(pathname, item.href));
  const [toggled, setToggled] = useState<boolean | null>(null);
  // Open while one of its pages is shown, unless the user folded it; a fold is kept until the next toggle.
  const open = !group.collapsible || (toggled ?? containsActive);
  const listId = `nav-${group.title.toLowerCase()}`;

  return (
    <div>
      {group.collapsible ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setToggled(!open)}
          className="flex w-full items-center gap-1 rounded-md px-2 pb-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {group.title}
          <ChevronRightIcon
            aria-hidden
            className={cn("size-3.5 transition-transform duration-150", open && "rotate-90")}
          />
        </button>
      ) : (
        <div className="px-2 pb-1 text-xs font-medium text-muted-foreground">{group.title}</div>
      )}
      {open ? (
        <ul id={listId} className="flex flex-col gap-px">
          {group.items.map((item) => {
            const active = isActiveRoute(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-8 items-center gap-2.5 rounded-lg px-2 text-[13px] transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    active && "bg-accent-soft font-medium text-accent hover:bg-accent-soft",
                  )}
                >
                  <item.icon
                    aria-hidden
                    strokeWidth={1.5}
                    className={cn("size-4 shrink-0", active ? "text-accent" : "text-muted-foreground")}
                  />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
