/** Ship computer lessons in reading order. Each prediction stands on its own. */
export const lessons = [
  {
    id: 'air',
    takeaway: 'Trace every path a request needs. Separate replicas can still fail together if they depend on one power source or relay.',
    title: 'Fault isolation',
    keywords: [
      'availability', 'redundancy', 'replication', 'replica', 'backup', 'failover', 'active replicas',
      'failure domain', 'single point of failure', 'power rail', 'host', 'deployment', 'oxygen', 'life support',
    ],
    question: 'How can both copies fail together?',
    answer: 'A replica is another running copy of a service. When you add one, I look for anything that could take both copies down. Everything one fault can disable belongs to the same failure domain for that fault. Fault isolation limits how far the damage spreads.',
    example: 'I run two copies of the galley’s cooling software on one computer. You stop one copy and the spare takes over. That switch is called failover. Now unplug the computer and both copies stop. Our first test covered a software crash and missed the power cut.',
    cost: 'A spare needs power and memory. If I ask both copies to work on every request, I also have to decide what to do with the second reply.',
    hint: 'Trace each copy back to its host, the computer it runs on. Which other parts does it need before it can answer you?',
    check: {
      prompt: 'Two cameras have separate batteries. Both send their pictures to my screen through a single relay. If the relay fails, how many live pictures reach me?',
      choices: [
        {
          label: 'One live picture',
          feedback: 'Switching cameras still sends the picture through the failed relay. Trace the route from either camera to my screen.',
          correct: false,
        },
        {
          label: 'No live pictures',
          feedback: 'Both cameras can keep recording, but the relay is the only path to my screen. Its failure cuts off both feeds.',
          correct: true,
        },
        {
          label: 'Two live pictures',
          feedback: 'Separate batteries protect the cameras against a battery failure. The pictures still depend on one shared relay.',
          correct: false,
        },
      ],
    },
  },
  {
    id: 'queue',
    takeaway: 'A queue changes when work can start. Priority can reorder waiting jobs, but it cannot interrupt a job that must run to completion.',
    title: 'Message queues',
    keywords: [
      'asynchronous', 'synchronous', 'blocking call', 'scheduler', 'scheduling', 'queue discipline',
      'arrival order', 'earliest deadline first', 'priority', 'processor', 'tick', 'latency', 'beacon', 'buoy', 'survey probe', 'archive',
    ],
    question: 'Will a queue make urgent work faster?',
    answer: 'A blocking call makes me wait for a reply. With asynchronous messaging, I can leave a request in a message queue and keep working. You still need a scheduling rule to decide which waiting job runs next. The processor has the same amount of work.',
    example: 'A tick is one unit of simulated time. At tick zero, my processor has two jobs. Sending a photo takes four ticks and sending a warning takes one. If I send the photo first, the warning arrives at tick five. If I reverse the order, it arrives at tick one.',
    cost: 'If I always pick the earliest deadline first, a steady stream of urgent messages can keep less urgent work waiting indefinitely.',
    hint: 'Mark when each job becomes available. At each point where the processor is free, which requests can it choose from? Compare finish times with deadlines.',
    check: {
      prompt: 'At tick zero my only processor starts a five-tick scan it must finish without interruption. A two-tick alarm job arrives at tick one with top priority. When does the alarm job finish?',
      choices: [
        {
          label: 'At tick seven',
          feedback: 'The scan finishes at tick five. The alarm gets the next turn and uses two more ticks, so it finishes at seven.',
          correct: true,
        },
        {
          label: 'At tick three',
          feedback: 'That would require the alarm to start the instant it arrives. Priority can change the waiting order, but this scan cannot pause.',
          correct: false,
        },
        {
          label: 'At tick five',
          feedback: 'Tick five is when the processor becomes free. The alarm still needs two ticks of its own.',
          correct: false,
        },
      ],
    },
  },
  {
    id: 'retry',
    takeaway: 'A receiver needs to recognize each request for as long as a repeat can arrive. Test a delayed retry after another order.',
    title: 'Safe retries',
    keywords: [
      'retry', 'duplicate', 'deduplication', 'idempotence', 'idempotency', 'idempotent receiver',
      'request number', 'command text', 'payload', 'sender', 'lost reply', 'receipt', 'history', 'pod', 'hangar',
    ],
    question: 'What if a reply gets lost?',
    answer: 'When I hear silence, the request or its reply could have gone missing. You might need to send the request again. An idempotent receiver handles a retry so that the same request has the same effect whether it arrives once or several times.',
    example: 'You ask me to reserve a cabin under request 12. I save the reservation with its number, but my reply goes missing. When 12 arrives again, I return the same cabin number. A new request, 13, can reserve another cabin even with identical wording.',
    cost: 'Saving past results takes space. If I forget one while a retry can still arrive, a delayed message could reserve a second cabin. A restart can erase that history too.',
    hint: 'Follow one request from the sender to the action it triggers. Where could another copy appear? What evidence of earlier work would still be there?',
    check: {
      prompt: 'A printer starts with an empty memory. It prints one label per request unless the number matches the previous request. I send 7, 7, 8, 7 in order. How many labels come out?',
      choices: [
        {
          label: 'Two labels',
          feedback: 'Two different numbers arrived. To print just two labels, the printer would need to remember 7 even after printing 8.',
          correct: false,
        },
        {
          label: 'Four labels',
          feedback: 'The first two requests have the same number. The printer still remembers 7 when the immediate repeat arrives.',
          correct: false,
        },
        {
          label: 'Three labels',
          feedback: 'The printer skips the immediate repeat of 7. Printing 8 replaces its memory of 7, so the final 7 prints again.',
          correct: true,
        },
      ],
    },
  },
  {
    id: 'overload',
    takeaway: 'Protect essential work first. Add optional features one at a time and check every deadline as well as total capacity.',
    title: 'Graceful degradation',
    keywords: [
      'overload', 'capacity', 'budget', 'load shedding', 'essential', 'optional', 'degraded mode',
      'prioritize', 'deadline', 'guidance', 'voice', 'charts', 'route', 'pod air', 'docking', 'blackout',
    ],
    question: 'What can we give up under overload?',
    answer: 'When I have more work than time, graceful degradation keeps the essential service running at a reduced level. Ask the crew what they must still be able to do. Then you can decide which extras to trim and check each deadline.',
    example: 'My telescope has six ticks before a moon slips out of view. Finding its position takes two ticks, saving a small image takes three, and adding color takes two. All seven ticks won’t fit. Without color I can save the position and image in five.',
    cost: 'A reduced service can lose useful information. In a gray image, two minerals that differ only in color look alike. I’d tell the survey crew what changed.',
    hint: 'Add up the time for essential work alone. As you add each extra, check when every required result arrives. Which deadline comes under pressure first?',
    check: {
      prompt: 'My only processor starts at tick zero. A warning takes two ticks and is due by tick three. A map takes four ticks and is due by eight. An optional photo takes three. Which schedule meets both deadlines?',
      choices: [
        {
          label: 'Map, then warning. Skip the photo.',
          feedback: 'The total is only six ticks, but the warning finishes at tick six. Dropping the photo leaves the earlier deadline unmet.',
          correct: false,
        },
        {
          label: 'Warning, then map. Skip the photo.',
          feedback: 'The warning finishes at tick two and the map at six. Two ticks remain before the map deadline, too few to fit the photo ahead of the map.',
          correct: true,
        },
        {
          label: 'Warning, then photo, then map.',
          feedback: 'The warning is on time. Adding the three-tick photo before the map pushes the map’s finish to tick nine, one tick late.',
          correct: false,
        },
      ],
    },
  },
  {
    id: 'tactics',
    takeaway: 'Test the quality the crew needs. A heartbeat can confirm a signal arrived while the service still fails to deliver useful data.',
    title: 'Architectural tactics',
    keywords: [
      'tactic', 'quality attribute', 'quality scenario', 'availability', 'performance', 'failure detection',
      'heartbeat', 'ping', 'echo', 'watchdog', 'timeout', 'recovery', 'monitor', 'probe',
    ],
    question: 'How do I choose a tactic?',
    answer: 'An architectural tactic is a design choice aimed at one quality you care about, such as how quickly I notice a failure. Give me a specific situation and a measurable goal. Then we can test whether the tactic helps enough.',
    example: 'You want to know when a rover falls silent. It sends me a heartbeat, a short signal, every two seconds. As its watchdog, I raise an alert after five seconds of silence. If the last signal arrived at second ten, I sound the alert at fifteen.',
    cost: 'A shorter wait detects silence sooner. It also gives delayed messages less time to reach me, so I may raise the alarm while the rover is healthy.',
    hint: 'Name the change you expect to see in the measurements. What would produce the same observation even if the part you suspect were working?',
    check: {
      prompt: 'A camera sends heartbeats through a separate connection while its image processor is stuck. I receive every heartbeat on time. What will a watchdog that checks only for silence report?',
      choices: [
        {
          label: 'No alert while the signals arrive',
          feedback: 'Each heartbeat resets the timer. To catch the stuck processor, I’d also need to check when the last fresh image arrived.',
          correct: true,
        },
        {
          label: 'An alert when the images stop',
          feedback: 'That needs a check on the images themselves. This watchdog sees only the heartbeat connection.',
          correct: false,
        },
        {
          label: 'An alert after one timeout period',
          feedback: 'A timeout is how long I can wait without a signal. Every on-time heartbeat starts that wait over.',
          correct: false,
        },
      ],
    },
  },
  {
    id: 'styles',
    takeaway: 'With publish-subscribe, each matching subscription receives the event. With a shared work queue, one worker handles each job.',
    title: 'Architectural styles',
    keywords: [
      'style', 'layered architecture', 'layers', 'module', 'dependency', 'pipes and filters',
      'pipe and filter', 'pipeline', 'publish-subscribe', 'publisher', 'subscriber', 'events', 'connector',
    ],
    question: 'Can one system use several styles?',
    answer: 'Yes. An architectural style gives you rules for organizing software. Layers limit which parts of my code can depend on others. In pipes and filters, independent stages transform a stream of data. With publish-subscribe, I announce an event and each interested subscriber can react.',
    example: 'I clean a telescope image, then sharpen it. A pipe carries the cleaned image to the next filter. When it’s ready, I publish an “image ready” event. Both the archive and your display subscribe, so each gets the news without the telescope naming either one.',
    cost: 'Adding a subscriber is easy, but tracing what happened gets harder. I can’t infer which subscriber finished first just from the order in which they signed up.',
    hint: 'Follow one item through the software. Are you tracing which code may use another part, how data changes, or who hears about an event?',
    check: {
      prompt: 'The bridge and the recorder each subscribe to my hatch events. Engineering adds a third independent subscription. With all three connected and delivery working, who gets the next hatch event?',
      choices: [
        {
          label: 'The first subscriber ready to work',
          feedback: 'That would fit workers sharing a single queue. Here each subscriber has its own subscription to the event.',
          correct: false,
        },
        {
          label: 'Only the bridge and the recorder',
          feedback: 'I publish the event without naming the recipients. The new subscription takes effect without a change to the publisher.',
          correct: false,
        },
        {
          label: 'All three subscribed systems',
          feedback: 'Each subscription matches hatch events. The three systems can react independently, and their finishing order may vary.',
          correct: true,
        },
      ],
    },
  },
  {
    id: 'tradeoffs',
    takeaway: 'Compare alternatives against every measurable requirement. A faster answer can be too old to use.',
    title: 'Design tradeoffs',
    keywords: [
      'software architecture', 'architectural decision', 'tradeoff', 'trade-off', 'decision record', 'rationale',
      'stakeholder', 'requirement', 'alternative', 'evidence', 'consequences', 'risk', 'caching', 'freshness',
    ],
    question: 'How do I defend a design decision?',
    answer: 'My architecture describes how the software fits together, where it runs and how the parts communicate. A tactic targets a particular quality within that design. To explain a tradeoff, tell me whose goal matters, what alternative you tested and what each choice costs.',
    example: 'I can fetch a new star chart from the observatory in four seconds or display yesterday’s local copy in one. Keeping that copy is called caching. The crew needs the chart within two seconds and accepts yesterday’s edition, so you can justify the faster local copy.',
    cost: 'Keeping a copy takes space and risks serving old information. I’d record how old the data can be and revisit the choice if the crew’s needs change.',
    hint: 'Compare two choices under the same conditions. Which crew requirement does each meet? Find one change in those conditions that could reverse your recommendation.',
    check: {
      prompt: 'A pilot needs a position within three seconds. It must be at most five seconds old when displayed. My saved position is already six seconds old and takes one second to display. I can measure a new position now and display it in two seconds. Which meets both limits?',
      choices: [
        {
          label: 'Either reading',
          feedback: 'Both arrive within three seconds, but the saved position is seven seconds old when it appears. Speed alone misses the age limit.',
          correct: false,
        },
        {
          label: 'Only the live reading',
          feedback: 'The live position appears in two seconds and is two seconds old. The saved position appears sooner but is already too old.',
          correct: true,
        },
        {
          label: 'Only the saved reading',
          feedback: 'The saved position appears fastest, but reading it again doesn’t refresh it. The pilot needs a recent measurement too.',
          correct: false,
        },
      ],
    },
  },
];
