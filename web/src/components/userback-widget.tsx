"use client";

import { useEffect, useRef } from "react";
import { useUser } from "@clerk/nextjs";
import Userback, { type UserbackWidget as Widget } from "@userback/widget";

const USERBACK_ACCESS_TOKEN = "A-4ZpPPe5LczvdcxjtN7NR41Dct";

/**
 * Loads the Userback feedback widget and identifies the signed-in user.
 *
 * Rendered from the root layout, so it lives for the whole session. The
 * widget is loaded once, as soon as Clerk knows who is signed in; a later
 * sign-in is passed on with `identify`. It is deliberately not destroyed on
 * unmount, which keeps React Strict Mode's double effect harmless.
 */
export function UserbackWidget() {
  const { user, isLoaded } = useUser();
  const loading = useRef<Promise<Widget | undefined> | null>(null);

  const id = user?.id;
  const name = user?.fullName ?? undefined;
  const email = user?.primaryEmailAddress?.emailAddress;

  useEffect(() => {
    if (!isLoaded) return;

    if (!loading.current) {
      loading.current = Userback(
        USERBACK_ACCESS_TOKEN,
        id ? { user_data: { id, info: { name, email } } } : undefined,
      ).catch((error: unknown) => {
        console.warn("Userback widget failed to initialize", error);
        return undefined;
      });
      return;
    }

    if (id) {
      void loading.current.then((widget) =>
        widget?.identify(id, { name, email }),
      );
    }
  }, [isLoaded, id, name, email]);

  return null;
}
