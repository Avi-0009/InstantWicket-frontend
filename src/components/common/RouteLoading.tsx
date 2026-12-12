import { LoaderCircle } from "lucide-react";

export default function RouteLoading() {
  return (
    <div className="route-loading" role="status">
      <LoaderCircle size={20} className="animate-spin" aria-hidden="true" />
      <span>Loading page</span>
    </div>
  );
}
