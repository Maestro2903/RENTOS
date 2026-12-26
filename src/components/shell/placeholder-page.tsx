import { Construction } from "lucide-react";

export function PlaceholderPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-xl font-semibold">{title}</h1>
      <div className="mt-16 flex flex-col items-center gap-3 text-center text-muted-foreground">
        <Construction className="size-10" />
        <p className="max-w-sm text-sm">{description}</p>
      </div>
    </div>
  );
}
