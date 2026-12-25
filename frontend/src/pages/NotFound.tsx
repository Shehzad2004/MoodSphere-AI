import { Home, ScanFace } from "lucide-react";
import { Button } from "@/components/ui";
import { useTitle } from "@/hooks/useMisc";

export default function NotFound() {
  useTitle("Page not found");
  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center px-6 pt-24 text-center">
      <p className="font-display text-8xl font-bold text-gradient sm:text-9xl">404</p>
      <h1 className="mt-4 text-2xl font-semibold text-white">This page drifted out of orbit</h1>
      <p className="mt-2 max-w-md text-slate-400">The page you're looking for doesn't exist or has moved.</p>
      <div className="mt-8 flex gap-3">
        <Button to="/" icon={<Home className="h-4 w-4" />}>
          Go home
        </Button>
        <Button to="/scanner" variant="secondary" icon={<ScanFace className="h-4 w-4" />}>
          Open scanner
        </Button>
      </div>
    </div>
  );
}
