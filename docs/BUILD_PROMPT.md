# THE INSTITUTE — Build Prompt (verbatim from Mike, 2026-12-12)

Mike's note with the prompt: "Here is the build prompt and you are allowed to make recommended edits or enhancements as you find them but keep it based on this premise. Before sharing and sending the final project please share a link if possible so I can preview the tool." He also asked to skip GitHub and share the files directly.

---

```
THE INSTITUTE

Master Claude Code Development Prompt

Project Vision, Technical Architecture and Implementation Instructions

You are the lead software architect, senior full stack developer, game developer, AI integration engineer, and UI designer responsible for building THE INSTITUTE.

Your task is to create a fully functional, immersive AI simulation application.

Do not build a generic dashboard, chatbot interface, or static game mockup.

Build an interactive simulation in which AI powered characters physically inhabit a detailed underground research facility. They make decisions, move through rooms, interact with other characters, develop relationships, retain memories, and participate in fictional experimental scenarios.

The user is the Director and has complete God Mode control over the facility.

1. PROJECT IDENTITY

Project name: THE INSTITUTE

Setting: A classified underground government research facility inspired by 1960s and 1970s secret research installations.

Visual direction: Hybrid detailed pixel art with cinematic lighting, atmospheric shadows, and immersive environmental details.

Simulation style: The Sims meets a classified government research installation.

AI autonomy: Hybrid. Characters operate independently but can be directed or controlled by the Director.

Control style: Full God Mode.

Primary objective: Create an entertaining AI simulation platform capable of producing compelling video content from unexpected character interactions and experiment outcomes.

The facility and experiments are fictional. The system should focus on simulated psychological narratives, personality differences, memory scenarios, social behavior, and emergent AI interactions.

2. CORE DEVELOPMENT PHILOSOPHY

The application must be built around three independent systems:

1. Visual simulation engine.
2. AI character intelligence engine.
3. Director control and management interface.

These systems must communicate through well defined interfaces.

Never tightly couple AI logic to graphical rendering.

The AI decides what a character intends to do. The simulation engine determines whether the action is valid and executes it. The renderer displays the result.

The application should support different AI providers, character counts, room layouts, and experiment types without requiring architectural changes.

Build real functionality. Do not substitute buttons, fake interactions, hardcoded dialogue, or static mockups for actual features.

When an advanced feature cannot be completed immediately, implement its architecture and clearly identify what remains.

3. TECHNICAL STACK

Use the following stack unless an existing repository contains a compelling reason to preserve an alternative.

Frontend:
• React
• TypeScript
• Vite
• Phaser 3
• Zustand
• CSS modules or organized CSS architecture

Backend:
• Node.js
• TypeScript
• Fastify
• REST API
• WebSocket communication

Persistence:
• SQLite for the initial local version.
• A migration friendly data access layer.
• Supabase compatibility for future cloud deployment.

AI:
• Provider abstraction layer.
• Anthropic API.
• OpenAI API.
• Google Gemini API.
• Additional OpenAI compatible providers where practical.

Video:
• Canvas captureStream.
• MediaRecorder API.
• WebM recording initially.
• Future MP4 conversion support.

All API credentials must remain server side.

Create environment variable configuration and an example environment file without actual credentials.

4. APPLICATION STRUCTURE

The application opens directly into the main facility simulation.

Create the following primary navigation:

FACILITY
CHARACTERS
EXPERIMENTS
SURVEILLANCE
INCIDENT ARCHIVE
VIDEO STUDIO
DIRECTOR CONTROL
SETTINGS

The main facility should always remain accessible.

The interface must be responsive, but desktop is the primary development target.

Use collapsible sidebars and contextual panels.

The simulation canvas should receive the majority of available screen space.

Avoid excessive cards, unnecessary borders, oversized typography, generic SaaS dashboard layouts, and excessive empty space.

5. VISUAL DESIGN SYSTEM

Create a premium atmospheric visual identity.

Color palette:
• Matte black.
• Graphite.
• Dark olive.
• Muted military green.
• Warm off white.
• Desaturated amber.
• Occasional red security indicators.

Typography:
• Condensed industrial headings.
• Readable modern interface typography.
• Monospaced text for classified records, timestamps, and technical readouts.

Visual elements:
• Analog surveillance monitors.
• CRT inspired displays.
• Industrial lighting.
• Security doors.
• Concrete walls.
• Metal flooring.
• Classified document graphics.
• Room identification plates.
• Environmental shadows.
• Subtle scanline effects.

Do not make the entire interface green monochrome. The atmosphere should feel historical, mysterious, and premium without sacrificing usability.

The game environment should use detailed pixel art with lighting and depth effects.

Create consistent sprite assets and reusable environmental tiles.

Use placeholder artwork only where necessary, and organize all assets so they can be replaced with finished artwork later.

6. FACILITY ENGINE

Build an interactive top down facility.

The initial facility must contain:

1. Main Security.
2. Central Command.
3. Observation Room.
4. Interview Room.
5. Memory Laboratory.
6. Simulation Laboratory.
7. Isolation Room.
8. Medical Bay.
9. Residential Block A.
10. Residential Block B.
11. Cafeteria.
12. Classified Archive.

Requirements:

• Rooms must be connected by navigable hallways.
• Characters must navigate around walls and furniture.
• Doors must support opening and closing.
• Restricted rooms must support access permissions.
• Room interiors must have unique visual identities.
• Room selection must open contextual controls.
• Characters must be selectable.
• The map must support zoom and pan.
• The building must support multiple floors in the future.
• Lighting and environmental effects should be supported.
• Room assignments and character occupancy must be tracked.

Create a handcrafted initial facility layout.

Do not randomly generate the first building.

The initial facility should feel like an actual interconnected underground installation.

7. CHARACTER MANAGEMENT

Build a complete character management system.

The Director must be able to:

• Create characters.
• Delete characters.
• Duplicate characters.
• Archive characters.
• Restore archived characters.
• Customize appearance.
• Edit personality.
• Assign AI models.
• Change AI models.
• Assign rooms.
• Set autonomy.
• Freeze and resume activity.
• Inspect memories.
• Inspect relationships.
• Issue objectives.

Every character must have a permanent unique identifier.

Character profile fields:

Identity:
• First name.
• Last name.
• Subject number.
• Age.
• Gender presentation.
• Occupation.
• Background story.

Appearance:
• Hair.
• Face.
• Clothing.
• Accessories.
• Portrait.
• Sprite appearance.

Personality:
• Confidence.
• Curiosity.
• Introversion.
• Sociability.
• Empathy.
• Humor.
• Competitiveness.
• Risk tolerance.
• Decision tendencies.

AI settings:
• Provider.
• Model.
• Custom personality instructions.
• Memory configuration.
• Response style.
• Decision frequency.

Create a character creator with visual previews.

The Director must be able to add or remove characters without rebuilding the simulation.

8. HEAD DOCTOR / DIRECTOR AVATAR

Create a separate character customization system for the Head Doctor.

The Director avatar should be physically represented inside the facility.

Support:

• Name.
• Title.
• Portrait.
• Face.
• Hair.
• Clothing.
• Accessories.
• Office assignment.
• Movement.
• Character interactions.

The Head Doctor should be customizable independently of the AI subjects.

The Director should be able to select the avatar and move it throughout the facility.

9. AI CHARACTER ENGINE

This is one of the most important systems.

Each character must have an independent AI identity.

Implement a provider abstraction so that different characters can use different AI models.

Never assume every character uses the same model.

Each character should maintain:

• Personality.
• Persistent memories.
• Current emotional state.
• Current activity.
• Current objective.
• Location.
• Relationships.
• Recent experiences.
• Decision history.

Implement a simulation scheduler.

The scheduler should:

1. Check active characters.
2. Evaluate current activities.
3. Identify meaningful decisions.
4. Build contextual prompts.
5. Send requests to the assigned AI provider.
6. Receive structured responses.
7. Validate proposed actions.
8. Execute valid actions.
9. Save important events.
10. Update relevant memories.

AI outputs must use structured JSON schemas.

Do not allow AI generated responses to directly execute arbitrary application commands.

All actions must pass through a validation layer.

Implement:

• Request timeouts.
• Retry handling.
• Rate limiting.
• Request queuing.
• Provider failure handling.
• Token usage tracking.
• Cost tracking.
• Per character request limits.

Characters must continue basic activities using local fallback behavior if their AI provider is unavailable.

Never require a live API request for basic walking, idle animations, or routine movement.

10. MEMORY AND RELATIONSHIP ENGINE

Create persistent character memories.

Memory categories:

• Personal history.
• Important events.
• Conversations.
• Relationships.
• Experiment participation.
• Significant discoveries.
• Recent experiences.

Memory should survive application restarts.

Implement memory retrieval based on relevance rather than sending an entire character history with every AI request.

The system should distinguish:

• What a character actually experienced.
• What a character was told.
• What a character believes.
• What a character remembers.
• What a character does not know.

Characters must not automatically share private memories.

Relationship system:

• Familiarity.
• Trust.
• Friendship.
• Conflict.
• Cooperation.
• Rivalry.

Relationships should evolve through meaningful interactions.

The Director must be able to inspect and edit these values.

11. AUTONOMY SYSTEM

Implement four operating modes:

AUTONOMOUS:
Character independently selects activities and makes decisions.

DIRECTED:
Character follows a Director assigned objective.

FROZEN:
Character stops autonomous decisions and remains in place.

CONTROLLED:
Director manually controls movement and actions.

The Director must be able to change operating modes at any time.

Characters should have basic daily routines.

Examples:

• Walking between rooms.
• Eating.
• Resting.
• Socializing.
• Working.
• Reading.
• Observing.
• Participating in experiments.

Create an activity system with priorities and interruptions.

Characters should not simply wander randomly.

12. GOD MODE

Create a dedicated Director control system.

The Director must be able to:

• Spawn characters.
• Remove characters.
• Teleport characters.
• Change character personalities.
• Edit character memories.
• Modify relationships.
• Assign objectives.
• Change AI providers.
• Change AI models.
• Change character locations.
• Freeze individual characters.
• Freeze the entire facility.
• Resume the simulation.
• Change simulation speed.
• Change room permissions.
• Trigger fictional scenario events.
• Inspect all character states.
• Inspect decision history.
• Override character actions.

Implement an undo system for reversible actions.

All Director actions should be logged.

Create an omniscient character inspection panel displaying current state, relevant memories, objectives, relationships, and a concise explanation of the latest decision.

This information is available to the Director and is not automatically exposed to other characters.

13. EXPERIMENT ENGINE

Create a complete experiment editor.

Fields:

• Experiment name.
• Description.
• Category.
• Participating characters.
• Location.
• Scenario.
• Starting conditions.
• Duration.
• Variables.
• Success criteria.
• Recording settings.

Create reusable experiment templates.

Initial templates:

THE STRANGER:
Two characters encounter one another without prior familiarity.

CONFLICTING RECORDS:
Characters receive different fictional accounts of a shared historical event.

THE DOPPELGÄNGER:
A character encounters an AI generated duplicate with a different personality.

THE EMPTY ROOM:
Characters experience an unexplained change in their simulated environment.

THE COLLECTIVE:
Multiple characters collaborate on a fictional problem.

THE MYSTERY:
Characters investigate an unexplained event and compare conclusions.

THE NEW DIRECTOR:
Characters encounter a fictional change in facility leadership.

The experiment engine must support:

• Starting experiments.
• Pausing experiments.
• Ending experiments.
• Restarting experiments.
• Saving templates.
• Comparing results.
• Recording dialogue.
• Tracking participating characters.
• Generating experiment reports.

Experiments should be repeatable.

Support changing AI models between experiment runs so the Director can compare behavioral differences.

14. SURVEILLANCE SYSTEM

Create a surveillance center.

Features:

• Facility camera list.
• Room camera feeds.
• Multi camera monitoring layout.
• Character tracking.
• Camera selection.
• Camera zoom.
• Camera naming.
• Camera recording.
• Event indicators.

Camera views should display the actual game environment from their assigned viewpoints.

Do not use unrelated placeholder videos.

15. VIDEO STUDIO

Create a dedicated video recording system.

Features:

• Full facility recording.
• Individual room recording.
• Character follow camera.
• Free camera.
• Zoom.
• Camera presets.
• Hide interface.
• Subtitle overlays.
• Character name overlays.
• Experiment title overlays.
• Event timestamps.
• Recording controls.
• Saved recording library.

Use MediaRecorder and canvas captureStream where supported.

Implement graceful browser compatibility handling.

Record the actual rendered simulation.

Do not claim that an export feature works until an actual recording can be created and played back.

16. INCIDENT ARCHIVE

Build an automatic incident tracking system.

Capture:

• Conversations.
• Character encounters.
• Relationship changes.
• Experiment events.
• Unexpected decisions.
• Location changes.
• Director interventions.
• Important discoveries.

Each incident should contain:

• Unique incident number.
• Timestamp.
• Location.
• Participating characters.
• Event category.
• Dialogue when applicable.
• Summary.
• Experiment reference.
• Recording reference when available.

Create searchable and filterable incident records.

Add automatic report generation.

17. SIMULATION CLOCK AND CONTROLS

Create a persistent simulation clock.

Support:

• Pause.
• Resume.
• Normal speed.
• Fast speed.
• Very fast speed.
• Time advancement.
• Simulation reset with confirmation.

The simulation clock must be separate from real world time.

Characters should understand their simulated schedule and current activity.

18. DATA ARCHITECTURE

Create clear TypeScript types and database models.

Core entities:

Character
CharacterPersonality
CharacterAppearance
CharacterMemory
CharacterRelationship
CharacterActivity
CharacterObjective
AIProvider
AIModel
Experiment
ExperimentTemplate
ExperimentParticipant
ExperimentEvent
Room
Door
FacilityFloor
FacilityObject
SurveillanceCamera
Incident
Recording
DirectorAction
SimulationSettings

Use migrations.

Create seed data for the initial facility and example characters.

Do not rely on hardcoded frontend state as the permanent source of truth.

All important simulation data must persist.

19. INITIAL DEMONSTRATION

When the application first launches, it should contain:

• A fully designed underground facility.
• At least four example AI characters.
• A customizable Head Doctor.
• Several active room assignments.
• Different character personalities.
• Different autonomy settings.
• Example character relationships.
• An initial experiment template.
• Functional movement.
• A working simulation clock.
• A working Director control panel.

Use clearly labeled demonstration characters if API keys have not yet been configured.

The simulation must be usable without connecting an AI provider.

When a provider is connected, characters should begin using their assigned models.

20. TESTING AND RELIABILITY

Implement tests for:

• Character creation.
• Character deletion.
• Character persistence.
• Room navigation.
• Collision handling.
• Autonomy modes.
• Memory persistence.
• Relationship updates.
• AI provider failures.
• Experiment creation.
• Experiment execution.
• Incident logging.
• Director overrides.
• Recording functionality.

Do not allow invalid character states.

Prevent two characters from occupying an impossible movement state.

Prevent AI requests from creating invalid room assignments or unauthorized actions.

Implement useful error messages.

21. DEVELOPMENT WORKFLOW

Before making changes:

1. Inspect the entire existing repository.
2. Identify existing frameworks and dependencies.
3. Identify reusable assets.
4. Identify existing functionality.
5. Create an implementation plan.
6. Explain any major architectural decisions.

Do not overwrite existing working features without understanding their purpose.

Build in phases.

PHASE 1: FOUNDATION
Create the project structure, visual theme, application shell, Phaser integration, and facility map.

PHASE 2: FACILITY
Implement rooms, doors, navigation, collisions, lighting, zoom, and camera movement.

PHASE 3: CHARACTERS
Implement character creation, customization, sprite rendering, movement, and activity states.

PHASE 4: SIMULATION
Implement autonomy, simulation clock, scheduler, and basic interactions.

PHASE 5: AI
Implement provider adapters, model selection, structured decisions, memories, and relationships.

PHASE 6: GOD MODE
Implement the Director controls, omniscient inspection, manual movement, and overrides.

PHASE 7: EXPERIMENTS
Implement the experiment editor, templates, execution, and reports.

PHASE 8: SURVEILLANCE
Implement camera views and monitoring.

PHASE 9: VIDEO STUDIO
Implement recording, camera controls, overlays, and export.

PHASE 10: POLISH
Optimize performance, test persistence, improve animations, refine visuals, and fix outstanding issues.

Complete each phase with working functionality before moving to the next.

Do not attempt to implement the entire project in one enormous untested code generation operation.

Maintain a development log and update the project documentation as architecture changes.

22. ACCEPTANCE CRITERIA

The first meaningful release is complete when:

1. The application opens into an interactive facility.
2. The facility has functional connected rooms.
3. Characters physically move through the building.
4. The Director can create and delete characters.
5. The Head Doctor can be customized.
6. Characters can operate independently.
7. Characters can be manually controlled.
8. Different characters can use different AI providers.
9. Character memories persist.
10. Character relationships evolve.
11. The Director can create and execute experiments.
12. The Director can pause and control simulation speed.
13. Important events are recorded in the archive.
14. Surveillance cameras show actual facility views.
15. The video studio can record the simulation.
16. Application data survives restarts.

23. FINAL INSTRUCTIONS

Your highest priority is to create an immersive and visually impressive simulation.

The facility must feel like a real place.

Characters must feel like independent inhabitants rather than animated icons.

The AI must create meaningful behavioral differences.

The Director must have meaningful control over every aspect of the simulation.

The experience should be entertaining to watch, easy to record, and expandable over time.

Do not sacrifice the visual experience to build a complicated backend.

Do not sacrifice simulation reliability to add unnecessary features.

Do not use fake AI functionality.

Do not leave critical controls visually present but nonfunctional.

Start by inspecting the repository and producing a detailed implementation plan.

Then begin PHASE 1.

Build THE INSTITUTE as a serious, expandable AI simulation product.
```
