import { OnboardingWizard } from "./wizard";

export const metadata = { title: "Add property — RentOS" };

export default function OnboardingPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-xl font-semibold">Add your property</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Set up floors, rooms and beds — you can fine-tune everything later.
      </p>
      <OnboardingWizard />
    </div>
  );
}
