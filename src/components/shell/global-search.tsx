"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

type Results = {
  tenants: { id: string; name: string; phone: string; roomName: string; propertyName: string }[];
  rooms: { id: string; name: string; propertyName: string; occupied: number; capacity: number }[];
};

export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Results>({ tenants: [], rooms: [] });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const query = q.trim();
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      if (query.length < 2) {
        setResults({ tenants: [], rooms: [] });
        return;
      }
      fetch(`/api/search?q=${encodeURIComponent(query)}`, {
        signal: ctrl.signal,
      })
        .then((r) => r.json())
        .then(setResults)
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  function go(href: string) {
    setOpen(false);
    setQ("");
    router.push(href);
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        <Search className="size-4" />
        <span className="hidden sm:inline">Search</span>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput
          placeholder="Search tenants or rooms…"
          value={q}
          onValueChange={setQ}
        />
        <CommandList>
          {q.trim().length >= 2 &&
            results.tenants.length === 0 &&
            results.rooms.length === 0 && (
              <CommandEmpty>No results.</CommandEmpty>
            )}
          {results.tenants.length > 0 && (
            <CommandGroup heading="Tenants">
              {results.tenants.map((t) => (
                <CommandItem
                  key={t.id}
                  value={`tenant-${t.id}-${t.name}`}
                  onSelect={() => go(`/app/tenants/${t.id}`)}
                >
                  <div>
                    <p>{t.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.propertyName} · Room {t.roomName} · {t.phone}
                    </p>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {results.rooms.length > 0 && (
            <CommandGroup heading="Rooms">
              {results.rooms.map((r) => (
                <CommandItem
                  key={r.id}
                  value={`room-${r.id}-${r.name}`}
                  onSelect={() => go(`/app/rooms`)}
                >
                  <div>
                    <p>Room {r.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.propertyName} · {r.occupied}/{r.capacity} occupied
                    </p>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
    </>
  );
}
