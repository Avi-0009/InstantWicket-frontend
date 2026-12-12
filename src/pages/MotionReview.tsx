import { FullScreenEvent } from "@/components/scoring/FullScreenEvent";
import { ProductHeading } from "@/components/common/ProductUI";
import { useSportQueue } from "@/hooks/useSportQueue";
import type { SportEvent } from "@/lib/sportEvents";

const events = [["4","Four"],["6","Six"],["WICKET","Wicket"],["FREE_HIT","Free hit"]] as const;
export default function MotionReview() {
  const { event, enqueue, advance } = useSportQueue();
  return <main className="product-page">
    <ProductHeading section="Local review" title="Sporting motion" description="Preview the same event components used in scoring and watching. These controls do not record deliveries."/>
    <FullScreenEvent event={event} onComplete={advance}/>
    <div className="product-actions">{events.map(([event,label]) => <button key={event} className="product-button" onClick={() => enqueue([event])}>{label}</button>)}<button className="product-button" onClick={() => enqueue(["4","4", "6"] as SportEvent[])}>Consecutive boundaries</button></div>
  </main>;
}
