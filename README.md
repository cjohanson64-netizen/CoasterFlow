# CoasterFlow V1
## Semantic Roller Coaster Simulator

A semantic roller coaster simulation built with:

* **Python** → physical simulation + runtime state
* **TryAngleTree (TAT)** → semantic interpretation + runtime meaning
* **React** → visualization + interaction

The project explores how semantic architecture can separate:

```txt
physical truth
semantic meaning
visual rendering
```

into independent but connected layers.

---

# Architecture

```txt
Python
  ↓ injects runtime state

TAT Runtime
  ↓ interprets semantic meaning

React Dashboard
  ↓ renders projections + controls
```

---

# Core Features

## Multi-Train Simulation

* Multiple independent coaster trains
* Real-time train progression
* Per-train speed, progress, and occupancy
* Automatic looping through track layouts

---

## Block Safety System

The simulator prevents collisions using occupancy-aware block logic.

Features include:

* Segment occupancy detection
* Automatic block waiting
* Block clearance progression
* Dispatch constraints
* Safe train spacing

Example behavior:

```txt
trainB waits at 100%
until trainA clears the next segment
```

---

## Custom Track Layouts

Users can dynamically build coaster layouts.

Current V1 features:

* Add/remove segments
* Custom segment ordering
* Runtime layout updates
* Live simulation reconfiguration

Track layouts are stored as simulation state:

```json
[
  "stationGraph",
  "dropGraph",
  "brakeRunGraph"
]
```

---

## Track Builder

React-based track builder UI with editable TAT-inspired segment templates.

Editable properties include:

* expectedDuration
* minComfortSpeed
* maxComfortSpeed
* intensity
* structuralHealth
* safetyMargin
* flowHealth
* comfortHealth
* readinessHealth

---

# TAT Semantic Layer

TAT acts as the semantic interpretation system.

Current semantic systems include:

* Runtime injection
* Dispatch meaning vocabulary
* Dispatch projection scaffolding
* Semantic occupancy interpretation
* Runtime state grafting

Example injection flow:

```txt
Python state
  ↓
@inject(runtimeState)
  ↓
TAT semantic graph
  ↓
projection
  ↓
React rendering
```

---

# Current Runtime Features

## Segment Semantics

Each segment exposes:

* occupancy
* occupancyCount
* occupyingTrainIds
* blockedApproachTrainIds
* health
* progress
* speed

---

## Train State

Each train tracks:

* segment_id
* speed
* progress
* elapsed_time
* held
* blocked
* blocked_segment

---

# Frontend Dashboard

The React dashboard includes:

* Runtime controls
* Train status cards
* Segment occupancy cards
* Dispatch fact panel
* Simulation event log
* Track builder UI

The frontend is intentionally componentized to avoid “God files.”

---

# Tech Stack

## Backend

* Python
* Flask

## Semantic Runtime

* TryAngleTree (TAT)

## Frontend

* React
* Vite

---

# Project Goals

This project is primarily a proof-of-concept for:

```txt
semantic simulation architecture
```

The long-term goal is exploring how TAT can:

* interpret runtime meaning
* coordinate semantic systems
* separate meaning from rendering
* provide semantic projections for AI and UI systems

---

# Future V2 Ideas

Potential future features:

* Dynamic coaster generation
* TAT-generated custom segments
* Semantic flow health scoring
* Ride comfort analysis
* Safety visualization overlays
* Real-time train scheduling
* Segment timing optimization
* Flow balancing
* Semantic AI coaster design
* Heatmaps and congestion projections# CoasterFlow
