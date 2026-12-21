---
layout: sebook
title: Design the next breakfast
description: Decide what a correspondence service can promise two friends on different planets.
permalink: /SEBook/interviews/mars-friends/design/
---

# Design the next breakfast

Ari and Noor each kept the breakfast they had promised. Each of them ate alone. The Mars residents’ cooperative has one question for your software company: **How can two friends keep a promise about a shared moment when they live by different days, a message needs minutes to cross, and their two mornings slide further apart every week?**

Bring your notebook and your debrief answers from the [stakeholder interviews]({{ '/SEBook/interviews/mars-friends/' | relative_url }}). Pick one answer that changed how you understood that Saturday. What did you believe before you heard it? The first Saturday’s breakfast worked and the third did not. What changed in between, and who could have seen it coming?

## What counts as keeping the promise?

Ari’s wishlist had one item: “Tell me the moment Noor has read my message”. That is a feature. Reconstruct what Ari did while waiting, then write down what Ari needed to know in order to decide what to do next. Check it against what Noor is willing to share and what Val says the relay can establish.

Ari also told you how messages travel, with complete confidence. List what he said about “Sent”, about sending again, and about Mars time. Which of those did Val correct? A stakeholder is the authority on what they did and what they need. For how the system works, check with the person who runs it, and check each account against the others before you write a requirement.

Write at least three user stories, one for each person you interviewed: a friend on Earth, a resident on Mars, and the steward of the relay. Take each benefit from that person’s own words. For every story, mark which part is the outcome that person needs and which part is a feature somebody proposed.

An outcome is something a person could notice or count. For example, Val counts the messages that come through twice because a sender grew nervous. A target for improving that number needs the cooperative’s agreement. Until someone with the authority agrees to it, the number is your hypothesis, and your notebook should say so.

## Give two designs the same bad morning

Use these fictional incidents to compare two plausible designs. For each one, write the words Ari would see on Earth and what would happen at Noor’s tablet on Mars.

| Incident | Decision for the product team |
| --- | --- |
| Ari has put an ending under the virtual mug. The greenhouse takes Noor’s whole week, and by her next breakfast she has written nothing. | Who can open what now? Compare holding both endings until both are written with sealing each one until its reader’s breakfast. Who can call a tin week, and what does the other friend see? |
| The ending has reached the habitat, and its delivery receipt is still waiting at the station. In a second run, the ending itself is still waiting for a pass. Ari has exactly the same evidence on Earth in both runs. | What can the service truthfully tell Ari in both cases? What new evidence would justify changing those words, and how old is that evidence when it arrives? |
| The story ending arrives after Noor’s breakfast. A photo of burnt toast arrives just as late. | Which should stay sealed, which can appear as soon as she is up, and who marks the difference? What must never appear on a lock screen? |

One design gives the reader a sealed message to open at a breakfast she chooses. Another holds both endings until each friend has contributed. Each protects a different part of the friendship. Predict where each would delight these two people and where it would make breakfast feel like an obligation. Choose a first release, identify one incident that would change your choice, and name the person you would ask about it.

## Turn a decision into an acceptance test

Write two quality attribute scenarios. For each, specify who or what triggers the event, what happens, the operating conditions, the part of the system involved, the observable response, and its measure.

The first is Noor’s quiet morning. She and Val gave you its numbers, so say who set each one. Name the clock that starts the measurement, its unit, and which mornings count. A deadline measured on Noor’s tablet can start when a message is already at the habitat. A deadline measured from Ari pressing send includes the crossing and the wait for a pass, and the cooperative controls neither.

The second is a status Ari can trust while a message is on its way. The interviews give you its response. Its measure is yours to propose, so label it as a proposal and name the person who could accept it.

Val’s account of distance and time sets conditions on both scenarios. For each fact, write the condition it adds. How old can a status be when Ari reads it? Which stretch of the trip can a timing promise cover? Whose minute does the measure count? Which weeks does the promise leave out?

Try to break each scenario by changing one condition. For example, the message is at the habitat but the tablet is offline. Or the message left Earth just before two weeks without contact. Which part of the promise still holds, and what would Ari’s phone say? Then write one open question in your own words, name the person who could answer it, and say what decision their answer would change. Noor named someone the service affects who was never on your list. What would you ask her?

If you reached Val’s last answer, it ended with questions about the first Saturday of the pilot. Answer them from your stories and scenarios.

Finally, look back at your own questions. Find one that carried an idea from you or from another person. How was it worded so that the listener could disagree, and how did they respond? [Reopen the interviews and notebook]({{ '/SEBook/interviews/mars-friends/' | relative_url }}).

## Where the case comes from

Nagin Cox describes how Earth-based rover teams had to ask which planet’s “tomorrow” a colleague meant. NASA gives approximate one-way light times of four to 24 minutes between Earth and Mars, with another journey for a reply. A Martian day lasts about 24 hours and 40 minutes, and Mars clocks stretch their hours to fit it. About every two years the Sun comes between the planets and missions stop sending commands for about two weeks. The residents, the breakfast, the relay station and the cooperative’s acceptance criteria are fictional. [Cox’s talk at the suggested passage](https://www.youtube.com/watch?v=9qd36_QPxSY&t=346s) · [NASA on communications latency](https://www.nasa.gov/missions/tech-demonstration/space-communications-7-things-you-need-to-know/) · [Mars solar time](https://www.giss.nasa.gov/tools/mars24/help/notes.html) · [Mars solar conjunction](https://www.jpl.nasa.gov/news/whats-mars-solar-conjunction-and-why-does-it-matter)

Heshmat and colleagues studied two pairs of relatives over five weeks. Listening in a corresponding part of the day gave recorded stories a sense of occasion. One participant who received no acknowledgment began to wonder whether her stories had been sent. Shakeri and Neustaedter subsequently explored how these ideas could apply to Earth–Mars households. These studies motivate questions to ask the two friends here. [FamilyStories field study](https://doi.org/10.1145/3313831.3376486) · [Earth-to-Mars design exploration](https://clab.iat.sfu.ca/pubs/Shakeri-EarthMars-SpaceWorkshopCHI2021.pdf)

Chou and colleagues found that senders’ explanations for an unanswered read receipt could differ from recipients’ reasons. That finding motivates the two runs with identical evidence on Earth. The cooperative can test whether a status statement is accurate and ask both friends how they interpret it. [Read-receipt study](https://doi.org/10.1145/3491102.3517496)

Bano and colleagues observed that student analysts went wrong most often in how they worded questions, which questions they left out, and the order in which they asked them. That is why the questions offered here ask for one thing at a time, start from what a person did or said, and name whose idea it is when they carry one. The people answering still push back. [Requirements elicitation interview study](https://par.nsf.gov/servlets/purl/10105611)
