# Skill mechanics

What changes when the document being written is a skill. The levers of the entry file apply in full.

## Who can start a skill

A skill is reachable by a model unless its frontmatter sets `disable-model-invocation: true`. A reachable skill keeps its description in every session, an always-on pointer: a model can start the skill on its own, another skill's step can start it, and the maintainer can still type its command. Write that description by the pointer lever.

A skill is command-only when only the maintainer starts it, which means no other skill's step, no handoff and no session the maintainer did not start reaches it. Its trigger is then command. A command-only skill puts no description in a session, so it costs nothing until it is typed, and its description is written for the maintainer choosing a command: one line on what the skill does, with no list of cases.

No skill can start a command-only skill, so a skill that depends on one tells the maintainer to run it. Make a skill command-only only together with that change to every skill that names it.
