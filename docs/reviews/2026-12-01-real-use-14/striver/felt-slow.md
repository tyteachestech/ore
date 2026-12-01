# Measured waits, slowest first

UI timings use performance.now() around the action and the stated ready condition. Request timings are separate, often overlapping/background, and must not be added to the UI times. Failed automation locators are excluded. Day 2 AI timing is an upper bound; Day 6 Explain reveal is not completed grading.

## UI action timings

| Day | Milliseconds | Ready condition |
|---|---:|---|
| 6 | 18455 | Day 6 Dig asks ready |
| 4 | 15421 | Day 4 Dig asks ready |
| 4 | 9377 | Day 4 Fact AI check |
| 2 | 9070 | Day 2 Fact AI check (upper bound: observer attached after click) |
| 2 | 1359 | Day 2 check-in reflection saved |
| 3 | 1150 | Day 3 phone Home |
| 4 | 824 | Day 4 make try mine |
| 2 | 798 | Day 2 leave to usable ending |
| 1 | 409 | Day 1 initial Home |
| 4 | 360 | Day 4 Home reload |
| 2 | 344 | Day 2 Home reload |
| 2 | 342 | Day 2 Good save |
| 1 | 229 | Day 1 rating Again |
| 6 | 86 | Day 6 phone Dig save without AI |
| 1 | 49 | Day 1 add practice plan |
| 6 | 42 | Day 6 Explain answer reveal (grading still running) |
| 1 | 40 | Day 1 reveal answer |

## Captured CLI request timings (from Day 4)

All captured requests, including fast reads and background work. The command argument after a command may be an exercise ID; only the operation is shown here.

| Day | Milliseconds | Operation |
|---|---:|---|
| 6 | 17628 | dig learning |
| 4 | 14305 | dig learning |
| 6 | 14284 | grade 01M8VQSKDVT7BNC0JSGA4WJVEE |
| 4 | 9235 | grade 01M8SAE1KKPARRTJF7QH6H72V1 |
| 4 | 7401 | tried 01M8S5DTQCH3PNWJT88GYYQ243 |
| 4 | 395 | session end |
| 4 | 365 | today |
| 7 | 304 | session start |
| 6 | 294 | session end |
| 6 | 286 | dig learning |
| 7 | 272 | today |
| 4 | 269 | stats --skill=learning |
| 7 | 267 | session end |
| 5 | 266 | today |
| 6 | 260 | review 01M8VQSKDVT7BNC0JSGA4WJVEE |
| 7 | 250 | today |
| 4 | 248 | dig learning |
| 4 | 248 | stats --skill=learning |
| 7 | 244 | review 01M8SAE1KVSFVZT20SBZZBZMFE |
| 4 | 227 | tried 01M8S5DTQCH3PNWJT88GYYQ243 |
| 4 | 224 | review 01M8SAE1KKPARRTJF7QH6H72V1 |
| 6 | 223 | stats --skill=learning |
| 4 | 222 | session start |
| 6 | 222 | today |
| 6 | 215 | dig learning |
| 6 | 214 | stats --skill=learning |
| 6 | 205 | session start |
| 7 | 205 | today |
| 4 | 201 | dig learning |
| 6 | 200 | today |
| 7 | 198 | stats --skill=learning |
| 7 | 196 | today |
| 4 | 189 | dig --ready |
| 7 | 183 | today |
| 6 | 173 | today |
| 7 | 173 | dig --ready |
| 4 | 161 | today |
| 7 | 159 | today |
| 7 | 155 | today |
| 7 | 154 | today |
| 7 | 152 | today |
| 7 | 141 | today |
| 6 | 139 | today |
| 4 | 127 | today |
| 7 | 125 | today |
