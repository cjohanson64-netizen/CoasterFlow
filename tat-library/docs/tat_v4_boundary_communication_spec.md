# TAT v4 Boundary Communication Spec

V4 adds a communication layer above graphs and networks without grouping networks into larger networks.

## Symbol family

```txt
:/   boundary declaration / contract
$/   communication surface / endpoint
./   local emission through a boundary channel
../  cross-boundary reception from an explicit boundary
```

Existing symbols keep their v3.2 meaning:

```txt
@    semantic execution/directives
->   internal execution flow
<-   external injection flow
<>   projection flow
:=   semantic binding
```

## Boundary declaration

```tat
boundaryName :/ {
  networks: [...],
  graphs: [...],
  exposes: [...],
  listens: [...],
}
```

V4 V1 requires at least one graph or network. Boundaries are declared contracts, not seeded runtime graphs.

## Emission

```tat
$/graph(performanceGraph)
  ./performanceCaptured {
    boundary: musicBoundary,
    payload: {
      student: singer,
      exercise: melody1,
      evidence: pitchTrace,
    },
  }
```

## Reception

```tat
$/graph(feedbackGraph)
  ../performanceCaptured {
    from: musicBoundary,
    boundary: feedbackBoundary,
    condition: @query(edge) {
      from: singer,
      relation: produced,
      to: pitchTrace,
    },
    action: generateFeedback,
  }
```

V4 V1 supports only `$/graph(...)`. Other endpoints such as `$/network(...)`, `$/node(...)`, and `$/edge(...)` are intentionally deferred.

## Runtime model

The runtime records declared boundaries and a communication trace. Route diagnostics include:

- `boundary_not_found`
- `graph_not_in_boundary`
- `channel_not_exposed`
- `channel_not_listened`
- `invalid_communication_endpoint`
- `emitted_unhandled_channel`
