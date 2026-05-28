import SegmentCard from "./SegmentCard";

export default function SegmentGrid({ segments, trains }) {
  function getTrainsForSegment(segmentId) {
    return trains.filter((train) => train.segment_id === segmentId);
  }

  return (
    <section className="segment-grid">
      {segments.map((segment) => (
        <SegmentCard
          key={segment.id}
          segment={segment}
          trains={getTrainsForSegment(segment.id)}
        />
      ))}
    </section>
  );
}