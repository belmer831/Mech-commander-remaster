# The commander's job

[Project memory](README.md) · [Design principles](design.md) · [Rulebook](rulebook/README.md) · [Decision histories](decisions.md)

**Give a player on a phone the satisfaction of making three different machines work as a team.** Put the hard choice where they can see it. Give them time to make it. Let the machines carry it out together. Show them enough of the result to make a better choice next time.

This is a synthesis of the game, its playtests and the design discussions. It describes what the work has been aiming at. The [open questions](history/open.md) are still open.

## A fight worth building

Kestrel is exposed. A red line points at it. Bastion is close, too close for its long-range launcher to help. The player can see the heavy tank winding up.

One commander pulls Kestrel back behind Bastion. Another keeps the scout firing and walks Bastion across the shot. A third breaks sight, then sends Kestrel down a gap the heavy cannot enter. A fourth has an angle to make the enemy switch targets before the shot. Each solution spends something different. There is no need for a new shield button.

Now put a damaged Warden on the return route. The light mech that spent the first half trying to avoid attention may need to attract it. Familiar ground changes meaning. The player has a reason to care which machine gets hit.

That is the design brief for [the rescue playtest](work/warden-evacuation.md). The scene illustrates the intended choice. It makes no claim that every route is balanced in the current build.

## Where the depth comes from

### Time belongs to the player

Plan gives the player time to think. Execute gives the order consequences. The scout is fast, the heavy has to turn, a missile is already in flight, and several enemies may change their minds. The player can stop and reconsider. Planning has value because those clocks run together.

The planning view has to earn trust. If it draws a route through a gap the chassis cannot traverse, the player learns to distrust every route. If it uses a hidden enemy's current location, the player learns to exploit the preview. Position, information and time all need the same rules on both sides of Execute.

### A mech is a set of capabilities

A disabled arm, a damaged heat sink and a slow turn should each suggest a different response. The scout with one working laser may still be the best spotter. An intact heavy with no shot can still absorb one. A rescue can succeed with a machine that can barely walk.

Make each chassis recognizable by how it solves a problem, then reinforce that distinction with silhouette, stride, weapons and sound. A model deserves its detail when the player can still identify its stance or missing arm at combat zoom.

### The map teaches

Give a weapon with a dead zone a short street. Give a scout a narrow flank. Give a long-range tank a lane that can be escaped during the warning. Give the escort a safe intermediate destination. The geometry lets the player form a plan before a caption explains it.

A narrow lane can teach a rule. A whole map of narrow lanes turns a tactical decision into repeated path correction. Large foreground buildings can make even a valid plan impossible to read. Check the actual portrait camera with the squad, coach and HUD present.

### Learning should transfer

An early lesson can specify a tap when the player is learning the controls. The next encounter should reveal whether the player understood the effect. The best evidence is an unprompted decision in a changed situation. If the coach supplies the route, timing and solution every time, a perfect completion rate tells us little about that skill.

[First Contact](history/missions.md) introduces the vocabulary. The rescue asks the player to protect another unit. Dead Air asks for coordination, restraint and an escape. These are different kinds of responsibility. Additional missions should be able to name the new responsibility they introduce.

### The battle follows you home

Recovering gear while under threat, extracting a damaged chassis and choosing between research and repairs connect the field to the Bay. Damage that vanishes immediately has little weight. Damage that strands the campaign makes experimentation too expensive. Give players a credible way back and a simulator where they can learn freely.

## How to judge a proposed change

| Ask | Evidence worth seeing |
| --- | --- |
| What can the player decide now? | Two plausible orders and different consequences, or a formerly obscure decision made readable. |
| What will they know before acting? | A full phone view in Plan with the risk, destination and selection visible. |
| What explains the outcome? | A short Execute sequence showing the lock, commitment, hit or escape, then the resulting state. |
| What survives the change? | A previously successful alternate tactic, a retry, a saved loadout or a comparison with the old build. |
| Where can they try again? | A useful checkpoint, an uncoached replay or an isolated drill. |

For cosmetic work, judge the intended improvement directly. A better foot plant or quieter backdrop can help the player read the scene without introducing a new mechanic.
