import { useMemo, useState } from "react";
import { postAction } from "../api/snapshotApi";

const SEGMENT_OPTIONS = [
    { id: "stationGraph", label: "Station" },
    { id: "liftGraph", label: "Lift Hill" },
    { id: "slideGraph", label: "Slide" },
    { id: "dropGraph", label: "Drop" },
    { id: "brakeRunGraph", label: "Brake Run" },
    { id: "customSegment", label: "Custom Segment" },
];

const CUSTOM_SEGMENT_DEFAULTS = {
    expectedDuration: 12,
    minComfortSpeed: 4,
    maxComfortSpeed: 9,
    intensity: 5,
    structuralHealth: 95,
    safetyMargin: 90,
    flowHealth: 85,
    comfortHealth: 85,
    readinessHealth: 90,
};

export default function TrackBuilderPanel({ snapshot, onRefresh }) {
    const [selectedSegment, setSelectedSegment] = useState("dropGraph");
    const [draftLayout, setDraftLayout] = useState(
        snapshot.trackLayout ?? ["stationGraph", "liftGraph", "slideGraph", "dropGraph", "brakeRunGraph"]
    );
    const [customSegment, setCustomSegment] = useState(CUSTOM_SEGMENT_DEFAULTS);

    const layoutLabels = useMemo(
        () =>
            draftLayout.map((segmentId) => {
                const option = SEGMENT_OPTIONS.find((segment) => segment.id === segmentId);
                return option?.label ?? segmentId;
            }),
        [draftLayout]
    );

    function addSegment() {
        setDraftLayout((current) => [...current, selectedSegment]);
    }

    function removeSegment(indexToRemove) {
        setDraftLayout((current) =>
            current.filter((_, index) => index !== indexToRemove)
        );
    }

    function updateCustomField(field, value) {
        setCustomSegment((current) => ({
            ...current,
            [field]: Number(value),
        }));
    }

    async function saveLayout() {
        await fetch("http://127.0.0.1:5050/api/track-layout", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                track_layout: draftLayout,
                custom_segment: customSegment,
            }),
        });

        await onRefresh();
    }

    return (
        <section className="panel track-builder-panel">
            <p className="eyebrow">Track Builder</p>
            <h2>Custom Coaster Layout</h2>

            <div className="builder-row">
                <select
                    value={selectedSegment}
                    onChange={(event) => setSelectedSegment(event.target.value)}
                >
                    {SEGMENT_OPTIONS.map((segment) => (
                        <option key={segment.id} value={segment.id}>
                            {segment.label}
                        </option>
                    ))}
                </select>

                <button onClick={addSegment}>Add Segment</button>
                <button onClick={saveLayout}>Save Layout</button>
            </div>

            <div className="layout-list">
                {draftLayout.map((segmentId, index) => {
                    const label =
                        SEGMENT_OPTIONS.find((segment) => segment.id === segmentId)?.label ??
                        segmentId;

                    return (
                        <div key={`${label}-${index}`} className="layout-item">
                            <span>
                                {index + 1}. {label}
                            </span>
                            <button
                                disabled={segmentId === "stationGraph"}
                                onClick={() => removeSegment(index)}
                            >
                                Remove
                            </button>
                        </div>
                    )
                })}
            </div>

            <fieldset className="custom-segment-fieldset">
                <legend>Custom Segment Template</legend>

                {Object.entries(customSegment).map(([field, value]) => (
                    <label key={field}>
                        <span>{field}</span>
                        <input
                            type="number"
                            value={value}
                            onChange={(event) => updateCustomField(field, event.target.value)}
                        />
                    </label>
                ))}
            </fieldset>
        </section>
    );
}