# P&ID and DCS reading test

© 2026 Nour Mustafa. All rights reserved.

Goal: measure whether LoopLab teaches students to read a P&ID and to operate a DCS loop.

## How to run it

1. Give the test before the student uses LoopLab. 15 minutes. No help.
2. The student works through Lab experiments 1, 2, 5, 6 and 11, including lesson 20.
3. Give the same test again. 15 minutes. No help.
4. Score 1 point per correct answer. Write down where students hesitated.
5. Compare the two scores per student. Note the questions that most students still miss.

Use the CDU-101 example as the drawing. Print it, or show it on screen in Build mode.

## Questions

1. What does the tag TT-102 tell you? Give the meaning of each letter.
2. TIC-102 is drawn as a circle inside a square. What does that symbol mean?
3. TT-102 is drawn as a plain circle. Where is that instrument?
4. Which valve does TIC-102 move? Trace the line that tells you.
5. What does a dashed line between two instruments carry?
6. FV-102 is marked FC. What does it do when the instrument air fails?
7. Which instruments belong to loop 102? How can you tell?
8. TIC-102 is in MAN. You lower its output. What happens to the furnace? Why?
9. What closes XV-102? Name both causes and the logic block that combines them.
10. After a trip of FSLL-101, XV-102 stays closed when the flow is back. Why? What must the operator do?
11. A controller is in MAN. Its set point follows the measurement. Why is that useful when you switch to AUTO?
12. An alarm clears before anyone acknowledges it. Does it leave the alarm list? Why?

## Answer key

1. T = temperature (measured variable), T = transmitter. 102 = loop number.
2. A DCS function on a shared display. The operator can reach it from the console.
3. In the field, mounted on the plant.
4. FV-102. A dashed signal line runs from the TIC-102 output to the actuator of FV-102.
5. A signal (here electrical or data), not process fluid.
6. It closes (fail closed). Without air the spring shuts it.
7. TT-102, TIC-102 and FV-102. They share the loop number 102.
8. FV-102 closes further, less fuel reaches the burner, and the furnace fires less. In MAN the controller does not correct.
9. UZ-102 (OR) trips it. Its inputs: FSLL-101 (no charge flow) and UZ-101 (NOT flame, so flame lost).
10. FSLL-101 latches. The operator must reset it after the cause is gone.
11. The switch is bumpless: the controller starts with no error, so the output does not jump.
12. No. An alarm stays on the list until it is normal and acknowledged.

## Limits

This test checks reading and basic operation. It does not check tuning, alarm management design or safety system design.
The CDU-101 drawing follows ISA-5.1 conventions as LoopLab draws them. Sites may use their own tag rules.
