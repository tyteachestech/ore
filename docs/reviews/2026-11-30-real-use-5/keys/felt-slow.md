# Felt slow — complete measured intervals

Times use monotonic performance.now() for action measurements and Playwright request timing for bridge responses. Key dispatch includes reading activeElement; it is not paint latency. Navigation observations include a deliberate 250 ms observation pause. The 2-second note delay is injected. The 11 ms Add endpoint was not independently validated and must not be treated as completed import time. Intentional polling pauses and selector timeouts are not application latency. Bridge timing started on Day 3; Day 1–2 AI work is not comprehensively timed.

| ms | Day | Measurement | Action |
|---:|---:|---|---|
| 13112.1 | 4 | CLI bridge response | tutor Give me one short retrieval practice question. |
| 10835.1 | 2 | UI endpoint | Explain check to completed feedback |
| 2300.5 | 4 | UI endpoint | Read: N with 2s delayed notes |
| 827.9 | 4 | CLI bridge response | models codex |
| 659.2 | 3 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 642.8 | 4 | CLI bridge response | notes 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 573.6 | 4 | CLI bridge response | backlinks 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 561.6 | 3 | CLI bridge response | ls --ids |
| 499.5 | 4 | CLI bridge response | opened 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 482.7 | 4 | CLI bridge response | skills |
| 401.0 | 4 | CLI bridge response | diagram 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 392.6 | 4 | CLI bridge response | notes 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 385.0 | 4 | CLI bridge response | today |
| 364.9 | 4 | CLI bridge response | show 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 362.8 | 4 | CLI bridge response | ls --ids |
| 356.0 | 4 | CLI bridge response | opened 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 344.8 | 4 | CLI bridge response | ls --archived |
| 344.3 | 4 | CLI bridge response | ls |
| 312.9 | 4 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 305.1 | 3 | CLI bridge response | session end |
| 300.3 | 4 | Navigation observation (includes fixed 250 ms) | Settings |
| 292.4 | 4 | CLI bridge response | settings |
| 290.6 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 289.9 | 4 | Navigation observation (includes fixed 250 ms) | Keyboard shortcuts |
| 288.2 | 4 | UI endpoint | Review: Day 4 Good to next |
| 285.4 | 2 | UI endpoint | Read: recall submit to next step |
| 282.8 | 4 | CLI bridge response | session end |
| 278.4 | 4 | Navigation observation (includes fixed 250 ms) | Go to Home |
| 278.2 | 3 | CLI bridge response | archive 01M8S64B2A3K3FT2R7RTRAHSTA |
| 276.7 | 3 | CLI bridge response | today |
| 276.5 | 4 | Navigation observation (includes fixed 250 ms) | New skill |
| 275.7 | 4 | Navigation observation (includes fixed 250 ms) | All sources |
| 273.6 | 4 | Navigation observation (includes fixed 250 ms) | Add source |
| 273.1 | 4 | Navigation observation (includes fixed 250 ms) | Tutor chat |
| 267.8 | 4 | Navigation observation (includes fixed 250 ms) | Go to Feed |
| 264.4 | 4 | Navigation observation (includes fixed 250 ms) | Go to Done |
| 262.2 | 4 | Navigation observation (includes fixed 250 ms) | Go to To read |
| 261.0 | 4 | Navigation observation (includes fixed 250 ms) | Ambience |
| 256.7 | 3 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 255.2 | 4 | Navigation observation (includes fixed 250 ms) | New collection |
| 253.2 | 3 | CLI bridge response | ls --ids |
| 248.4 | 4 | CLI bridge response | backlinks 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 246.9 | 4 | CLI bridge response | diagram 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 241.1 | 3 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 235.3 | 4 | CLI bridge response | opened 01M8S64B2A3K3FT2R7RTRAHSTA |
| 234.5 | 3 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 233.5 | 3 | CLI bridge response | review 01M8QEQTK03F4ZK06CTCJHB8QH |
| 232.4 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 231.8 | 4 | CLI bridge response | inbox --import |
| 231.6 | 4 | CLI bridge response | today |
| 229.0 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 228.8 | 3 | CLI bridge response | pin 01M8S64B2A3K3FT2R7RTRAHSTA |
| 228.3 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 227.7 | 4 | CLI bridge response | backlinks 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 227.4 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 224.7 | 3 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 224.5 | 4 | CLI bridge response | show 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 223.1 | 3 | CLI bridge response | archive 01M8S64B2A3K3FT2R7RTRAHSTA |
| 221.9 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 221.7 | 3 | CLI bridge response | opened 01M8S64B2A3K3FT2R7RTRAHSTA |
| 219.2 | 4 | CLI bridge response | annotate 01M8YA8XZ2EGFVY9JDGWT7F6XE |
| 217.3 | 4 | CLI bridge response | archive 01M8S64B2A3K3FT2R7RTRAHSTA |
| 217.1 | 4 | CLI bridge response | archive 01M8S64B2A3K3FT2R7RTRAHSTA |
| 214.4 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 213.7 | 4 | CLI bridge response | session start |
| 213.3 | 3 | CLI bridge response | archive 01M8S64B2A3K3FT2R7RTRAHSTA |
| 211.7 | 3 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 210.8 | 4 | CLI bridge response | annotate 01M8YA8XZ2EGFVY9JDGWT7F6XE |
| 210.4 | 4 | CLI bridge response | search Recall |
| 210.1 | 3 | CLI bridge response | skills |
| 209.6 | 3 | CLI bridge response | session start |
| 209.0 | 3 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 207.0 | 4 | CLI bridge response | search New collection |
| 206.4 | 3 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 206.2 | 4 | CLI bridge response | search Ambience |
| 205.1 | 3 | CLI bridge response | annotate 01M8VQRY2XNB4086J07SYJ1KVS |
| 203.9 | 4 | CLI bridge response | ls --ids |
| 203.0 | 3 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 202.9 | 3 | CLI bridge response | ls --archived |
| 202.5 | 3 | CLI bridge response | today |
| 202.5 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 201.2 | 3 | CLI bridge response | dig --ready |
| 200.3 | 4 | CLI bridge response | archive 01M8S64B2A3K3FT2R7RTRAHSTA |
| 200.1 | 4 | CLI bridge response | annotate 01M8YA8XZ2EGFVY9JDGWT7F6XE |
| 199.7 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 199.6 | 3 | CLI bridge response | opened 01M8S64B2A3K3FT2R7RTRAHSTA |
| 199.1 | 4 | CLI bridge response | today |
| 198.4 | 4 | CLI bridge response | chat --set |
| 197.3 | 4 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 196.6 | 4 | CLI bridge response | skills |
| 196.4 | 3 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 196.0 | 4 | CLI bridge response | review 01M8QEQTK1GR6R0QFVVBS3TDBH |
| 195.4 | 3 | CLI bridge response | pin 01M8S64B2A3K3FT2R7RTRAHSTA |
| 195.4 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 195.3 | 4 | CLI bridge response | backlinks 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 195.0 | 4 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 194.3 | 4 | CLI bridge response | today |
| 193.7 | 4 | CLI bridge response | notes 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 193.6 | 3 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 193.5 | 4 | CLI bridge response | today |
| 193.3 | 4 | CLI bridge response | skills |
| 192.7 | 1 | UI endpoint | Review: Again to next question |
| 192.5 | 4 | CLI bridge response | annotate 01M8YA8XZ2EGFVY9JDGWT7F6XE |
| 192.1 | 4 | CLI bridge response | search Go to Done |
| 191.8 | 4 | CLI bridge response | archive 01M8S64B2A3K3FT2R7RTRAHSTA |
| 191.8 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 191.5 | 4 | CLI bridge response | ls |
| 191.5 | 3 | CLI bridge response | card show |
| 191.5 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 190.5 | 3 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 190.5 | 3 | CLI bridge response | archive 01M8S64B2A3K3FT2R7RTRAHSTA |
| 190.4 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 190.2 | 4 | CLI bridge response | today |
| 189.9 | 3 | CLI bridge response | archive 01M8S64B2A3K3FT2R7RTRAHSTA |
| 189.5 | 4 | CLI bridge response | ls --ids |
| 189.3 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 189.2 | 4 | CLI bridge response | pin 01M8S64B2A3K3FT2R7RTRAHSTA |
| 189.1 | 4 | CLI bridge response | search Recall |
| 188.8 | 3 | CLI bridge response | annotate 01M8VQRY2XNB4086J07SYJ1KVS |
| 188.7 | 3 | CLI bridge response | search Keyboard practice journal revised |
| 188.4 | 3 | CLI bridge response | archive 01M8S64B2A3K3FT2R7RTRAHSTA |
| 188.3 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 188.2 | 3 | CLI bridge response | annotate 01M8VQRY2XNB4086J07SYJ1KVS |
| 188.2 | 4 | CLI bridge response | annotate 01M8YA8XZ2EGFVY9JDGWT7F6XE |
| 188.2 | 3 | CLI bridge response | review 01M8QEQTK03F4ZK06CTCJHB8QH |
| 187.2 | 3 | CLI bridge response | review 01M8QEQTK03F4ZK06CTCJHB8QH |
| 187.2 | 4 | CLI bridge response | notes 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 186.5 | 3 | CLI bridge response | annotate 01M8VQRY2XNB4086J07SYJ1KVS |
| 186.5 | 4 | CLI bridge response | search Go to Feed |
| 186.3 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 185.7 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 185.6 | 3 | CLI bridge response | archive 01M8S64B2A3K3FT2R7RTRAHSTA |
| 184.8 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 184.6 | 3 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 184.1 | 4 | CLI bridge response | today |
| 183.9 | 3 | CLI bridge response | today |
| 183.7 | 3 | CLI bridge response | highlight 01M8S64B2A3K3FT2R7RTRAHSTA |
| 183.7 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 183.6 | 3 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 183.5 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 183.3 | 4 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 183.3 | 4 | CLI bridge response | archive 01M8S64B2A3K3FT2R7RTRAHSTA |
| 182.9 | 3 | CLI bridge response | ls --ids |
| 182.8 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 182.4 | 3 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 182.2 | 4 | CLI bridge response | diagram 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 182.2 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 181.6 | 4 | CLI bridge response | pin 01M8S64B2A3K3FT2R7RTRAHSTA |
| 181.3 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 181.3 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 181.2 | 3 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 181.1 | 4 | CLI bridge response | review 01M8QEQTK1GR6R0QFVVBS3TDBF |
| 181.1 | 3 | CLI bridge response | annotate 01M8VQRY2XNB4086J07SYJ1KVS |
| 180.6 | 4 | CLI bridge response | chat --set |
| 180.6 | 4 | CLI bridge response | notes 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 180.6 | 3 | CLI bridge response | show 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 180.0 | 3 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 179.8 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 179.8 | 3 | CLI bridge response | annotate 01M8VQRY2XNB4086J07SYJ1KVS |
| 179.6 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 179.5 | 4 | CLI bridge response | ls --ids |
| 179.0 | 4 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 178.7 | 4 | CLI bridge response | search Archived |
| 177.8 | 4 | CLI bridge response | pin 01M8S64B2A3K3FT2R7RTRAHSTA |
| 177.8 | 3 | CLI bridge response | ls --archived |
| 177.1 | 4 | CLI bridge response | backlinks 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 176.9 | 3 | CLI bridge response | search Archived |
| 176.8 | 4 | CLI bridge response | models claude |
| 176.7 | 3 | CLI bridge response | annotate 01M8VQRY2XNB4086J07SYJ1KVS |
| 176.5 | 4 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 176.2 | 4 | CLI bridge response | feed |
| 176.0 | 4 | CLI bridge response | ls --ids |
| 175.9 | 3 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 175.8 | 4 | CLI bridge response | highlight 01M8S64B2A3K3FT2R7RTRAHSTA |
| 175.7 | 4 | CLI bridge response | search Settings |
| 175.7 | 4 | CLI bridge response | ls --ids |
| 175.6 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 175.6 | 4 | CLI bridge response | ls --archived |
| 175.6 | 4 | CLI bridge response | today |
| 175.0 | 3 | CLI bridge response | today |
| 174.9 | 4 | CLI bridge response | today |
| 174.5 | 3 | CLI bridge response | today |
| 174.3 | 4 | CLI bridge response | search Add source |
| 174.3 | 4 | CLI bridge response | today |
| 173.1 | 3 | CLI bridge response | settings |
| 173.0 | 4 | CLI bridge response | today |
| 172.6 | 3 | CLI bridge response | annotate 01M8VQRY2XNB4086J07SYJ1KVS |
| 172.4 | 3 | CLI bridge response | today |
| 172.1 | 4 | CLI bridge response | annotate 01M8YA8XZ2EGFVY9JDGWT7F6XE |
| 172.0 | 4 | CLI bridge response | annotate 01M8YA8XZ2EGFVY9JDGWT7F6XE |
| 172.0 | 4 | CLI bridge response | annotate 01M8YA8XZ2EGFVY9JDGWT7F6XE |
| 171.8 | 3 | CLI bridge response | today |
| 171.8 | 4 | CLI bridge response | show 01M8QEQSG5X8CDMJDPBE3ZXQ6V |
| 171.7 | 3 | CLI bridge response | today |
| 171.6 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 171.3 | 4 | CLI bridge response | search The Testing Effect |
| 171.2 | 3 | CLI bridge response | due --start |
| 171.1 | 4 | CLI bridge response | ls --ids |
| 170.6 | 4 | CLI bridge response | notes 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 170.4 | 4 | CLI bridge response | notes 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 170.3 | 4 | CLI bridge response | today |
| 169.9 | 4 | CLI bridge response | ls --archived |
| 169.7 | 4 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 169.7 | 4 | CLI bridge response | today |
| 169.7 | 4 | CLI bridge response | search The Testing Effect |
| 169.5 | 4 | CLI bridge response | ls --ids |
| 169.3 | 3 | CLI bridge response | ls --ids |
| 168.5 | 4 | CLI bridge response | ls --ids |
| 167.9 | 4 | CLI bridge response | notes 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 167.9 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 167.8 | 4 | CLI bridge response | diagram 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 167.7 | 3 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 167.7 | 3 | CLI bridge response | pin 01M8S64B2A3K3FT2R7RTRAHSTA |
| 167.6 | 4 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 167.5 | 3 | CLI bridge response | today |
| 167.5 | 4 | CLI bridge response | ls --ids |
| 167.3 | 4 | CLI bridge response | diagram 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 167.3 | 3 | CLI bridge response | today |
| 167.0 | 4 | CLI bridge response | today |
| 166.5 | 4 | CLI bridge response | search Keyboard practice journal revised |
| 166.4 | 4 | CLI bridge response | card show |
| 166.1 | 4 | CLI bridge response | search Keyboard practice journal final |
| 166.0 | 4 | CLI bridge response | card show |
| 165.3 | 3 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 165.1 | 4 | CLI bridge response | search All sources |
| 164.7 | 4 | CLI bridge response | settings |
| 164.6 | 3 | CLI bridge response | ls --ids |
| 164.3 | 3 | CLI bridge response | today |
| 164.3 | 3 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 164.3 | 4 | CLI bridge response | search The Testing Effect |
| 164.2 | 4 | CLI bridge response | search New skill |
| 163.3 | 3 | CLI bridge response | ls --ids |
| 163.1 | 4 | CLI bridge response | ls --ids |
| 163.1 | 3 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 162.7 | 4 | CLI bridge response | ls --ids |
| 162.5 | 4 | CLI bridge response | ls --ids |
| 162.1 | 4 | CLI bridge response | ls --ids |
| 162.0 | 3 | CLI bridge response | today |
| 161.5 | 3 | CLI bridge response | ls --ids |
| 161.5 | 4 | CLI bridge response | today |
| 161.4 | 3 | CLI bridge response | ls --ids |
| 161.4 | 4 | CLI bridge response | ls |
| 161.3 | 4 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 161.3 | 4 | CLI bridge response | ls --ids |
| 161.2 | 4 | CLI bridge response | opened 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 161.2 | 4 | CLI bridge response | tries --now |
| 160.9 | 3 | CLI bridge response | ls --ids |
| 160.8 | 3 | CLI bridge response | ls --ids |
| 160.7 | 4 | CLI bridge response | opened 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 160.6 | 4 | CLI bridge response | settings |
| 160.4 | 4 | CLI bridge response | today |
| 160.4 | 4 | CLI bridge response | tables --status |
| 160.4 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 160.3 | 4 | CLI bridge response | search Go to Home |
| 160.0 | 4 | CLI bridge response | ls --ids |
| 160.0 | 4 | CLI bridge response | card show |
| 159.9 | 4 | CLI bridge response | settings |
| 159.9 | 3 | CLI bridge response | ls --ids |
| 159.5 | 4 | CLI bridge response | ls --ids |
| 159.5 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 159.4 | 4 | CLI bridge response | search Go to To read |
| 159.3 | 3 | CLI bridge response | card show |
| 158.8 | 4 | CLI bridge response | search The Testing Effect |
| 158.6 | 4 | CLI bridge response | today |
| 158.5 | 4 | CLI bridge response | opened 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 158.1 | 4 | CLI bridge response | show 01M8QEQSG8ERVDD5K6DT1C7PCB |
| 158.1 | 4 | CLI bridge response | card show |
| 157.9 | 4 | CLI bridge response | search Recall |
| 157.9 | 4 | CLI bridge response | today |
| 157.5 | 4 | CLI bridge response | tables --status |
| 157.1 | 4 | CLI bridge response | ls --ids |
| 157.1 | 4 | CLI bridge response | skills |
| 157.1 | 3 | CLI bridge response | ls --ids |
| 157.0 | 4 | CLI bridge response | search The Testing Effect |
| 157.0 | 4 | CLI bridge response | opened 01M8S64B2A3K3FT2R7RTRAHSTA |
| 157.0 | 3 | CLI bridge response | search Keyboard practice journal |
| 156.2 | 4 | CLI bridge response | ls --ids |
| 156.1 | 4 | CLI bridge response | dig --ready |
| 156.1 | 3 | CLI bridge response | card show |
| 155.6 | 4 | CLI bridge response | ls --ids |
| 155.6 | 4 | CLI bridge response | search Tutor chat |
| 154.7 | 4 | CLI bridge response | settings |
| 154.6 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 154.5 | 4 | CLI bridge response | skills |
| 154.4 | 4 | CLI bridge response | ls --ids |
| 154.2 | 4 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 154.1 | 4 | CLI bridge response | card show |
| 153.9 | 3 | CLI bridge response | ls --ids |
| 153.5 | 3 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 153.3 | 4 | CLI bridge response | ls --ids |
| 153.3 | 4 | CLI bridge response | ls --ids |
| 153.2 | 4 | CLI bridge response | ls --ids |
| 152.5 | 4 | CLI bridge response | search Keyboard shortcuts |
| 151.7 | 4 | CLI bridge response | settings |
| 151.1 | 3 | CLI bridge response | ls --ids |
| 150.4 | 4 | CLI bridge response | ls --ids |
| 149.7 | 4 | CLI bridge response | today |
| 149.4 | 4 | CLI bridge response | ls --ids |
| 149.3 | 4 | CLI bridge response | ls --ids |
| 148.7 | 4 | CLI bridge response | ls --ids |
| 148.7 | 4 | CLI bridge response | ls --ids |
| 148.1 | 4 | CLI bridge response | ls --ids |
| 147.9 | 4 | CLI bridge response | ls --ids |
| 147.9 | 4 | CLI bridge response | ls --ids |
| 147.3 | 3 | CLI bridge response | ls --ids |
| 147.2 | 3 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 147.0 | 4 | CLI bridge response | ls --ids |
| 146.2 | 3 | CLI bridge response | ls --ids |
| 145.6 | 4 | CLI bridge response | inbox --import |
| 145.6 | 2 | Key dispatch + focus read | Meta+ArrowDown |
| 145.1 | 3 | CLI bridge response | ls |
| 144.7 | 4 | CLI bridge response | ls --ids |
| 143.8 | 4 | CLI bridge response | today |
| 142.5 | 3 | CLI bridge response | today |
| 139.9 | 4 | CLI bridge response | ls --archived |
| 136.4 | 4 | CLI bridge response | ls |
| 136.0 | 4 | CLI bridge response | ls |
| 133.2 | 4 | CLI bridge response | ls --archived |
| 133.0 | 3 | CLI bridge response | ls --ids |
| 132.8 | 3 | CLI bridge response | today |
| 131.8 | 4 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 130.8 | 3 | CLI bridge response | today |
| 130.6 | 4 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 128.4 | 4 | CLI bridge response | today |
| 127.7 | 4 | CLI bridge response | today |
| 126.5 | 3 | CLI bridge response | today |
| 126.0 | 4 | CLI bridge response | today |
| 125.8 | 4 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 124.0 | 4 | CLI bridge response | today |
| 121.4 | 4 | CLI bridge response | backlinks 01M8S64B2A3K3FT2R7RTRAHSTA |
| 121.0 | 4 | CLI bridge response | due --start |
| 120.4 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 120.1 | 3 | CLI bridge response | today |
| 118.4 | 4 | CLI bridge response | ls |
| 118.1 | 3 | CLI bridge response | today |
| 118.1 | 4 | CLI bridge response | today |
| 117.7 | 4 | CLI bridge response | today |
| 117.5 | 4 | CLI bridge response | edit 01M8S64B2A3K3FT2R7RTRAHSTA |
| 117.3 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 117.1 | 4 | CLI bridge response | diagram 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 116.4 | 4 | CLI bridge response | today |
| 116.2 | 4 | CLI bridge response | today |
| 115.9 | 4 | CLI bridge response | today |
| 115.7 | 3 | CLI bridge response | today |
| 115.5 | 3 | CLI bridge response | today |
| 115.3 | 4 | CLI bridge response | today |
| 115.3 | 4 | CLI bridge response | today |
| 115.2 | 3 | CLI bridge response | today |
| 115.0 | 3 | CLI bridge response | today |
| 114.5 | 3 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 113.9 | 3 | CLI bridge response | today |
| 113.9 | 4 | CLI bridge response | show 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 113.8 | 4 | CLI bridge response | ls |
| 113.7 | 3 | CLI bridge response | ls |
| 113.0 | 4 | CLI bridge response | ls --archived |
| 112.4 | 4 | CLI bridge response | today |
| 112.1 | 3 | CLI bridge response | today |
| 112.0 | 4 | CLI bridge response | settings |
| 111.7 | 4 | CLI bridge response | show 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 111.5 | 4 | CLI bridge response | today |
| 111.1 | 4 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 110.3 | 4 | CLI bridge response | today |
| 109.6 | 4 | CLI bridge response | today |
| 108.3 | 4 | CLI bridge response | today |
| 106.7 | 4 | CLI bridge response | today |
| 106.1 | 4 | CLI bridge response | ls --archived |
| 105.8 | 3 | CLI bridge response | notes 01M8S64B2A3K3FT2R7RTRAHSTA |
| 105.6 | 4 | CLI bridge response | today |
| 105.3 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 104.2 | 4 | CLI bridge response | ls --ids |
| 104.1 | 4 | CLI bridge response | show 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 103.9 | 4 | CLI bridge response | backlinks 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 102.9 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 102.7 | 4 | CLI bridge response | inbox --import |
| 101.5 | 4 | CLI bridge response | backlinks 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 100.9 | 4 | CLI bridge response | backlinks 01M8QEQSG3Y6BD0QQEANP2VZBT |
| 99.1 | 4 | CLI bridge response | show 01M8S64B2A3K3FT2R7RTRAHSTA |
| 98.7 | 4 | CLI bridge response | ls --ids |
| 52.9 | 4 | Key dispatch + focus read | Meta+Digit0 |
| 51.7 | 3 | Key dispatch + focus read | Enter |
| 49.4 | 1 | Key dispatch + focus read | Meta+Slash |
| 48.8 | 4 | Key dispatch + focus read | Enter |
| 47.7 | 4 | Key dispatch + focus read | Enter |
| 47.3 | 2 | Key dispatch + focus read | Enter |
| 46.1 | 4 | Key dispatch + focus read | Meta+Digit0 |
| 45.0 | 2 | Key dispatch + focus read | Enter |
| 44.8 | 4 | Key dispatch + focus read | n |
| 44.7 | 3 | Key dispatch + focus read | Meta+Comma |
| 44.0 | 1 | Key dispatch + focus read | ArrowDown |
| 41.2 | 4 | Key dispatch + focus read | Meta+Digit0 |
| 40.9 | 4 | Key dispatch + focus read | Meta+k |
| 40.5 | 1 | Key dispatch + focus read | Enter |
| 40.0 | 2 | Key dispatch + focus read | Meta+Comma |
| 39.6 | 3 | Key dispatch + focus read | Meta+Digit0 |
| 39.4 | 4 | Key dispatch + focus read | Enter |
| 39.0 | 3 | Key dispatch + focus read | n |
| 38.6 | 4 | Key dispatch + focus read | Escape |
| 38.6 | 4 | Key dispatch + focus read | Enter |
| 38.2 | 1 | UI endpoint | Open: Review chooser |
| 37.7 | 4 | Key dispatch + focus read | Escape |
| 37.7 | 3 | Key dispatch + focus read | Meta+Shift+a |
| 37.6 | 1 | Key dispatch + focus read | Enter |
| 37.0 | 4 | Key dispatch + focus read | Meta+Digit0 |
| 36.7 | 1 | Key dispatch + focus read | Enter |
| 36.5 | 2 | Key dispatch + focus read | Meta+Digit0 |
| 36.2 | 4 | Key dispatch + focus read | Meta+k |
| 35.7 | 1 | Key dispatch + focus read | Meta+Digit0 |
| 35.6 | 3 | Key dispatch + focus read | Meta+ArrowDown |
| 35.0 | 1 | Key dispatch + focus read | Enter |
| 34.2 | 3 | Key dispatch + focus read | Enter |
| 33.6 | 4 | Key dispatch + focus read | Meta+Digit0 |
| 33.2 | 4 | Key dispatch + focus read | Escape |
| 33.0 | 1 | UI endpoint | Read: open Testing Effect |
| 32.1 | 2 | Key dispatch + focus read | n |
| 32.0 | 1 | Key dispatch + focus read | n |
| 31.7 | 1 | Key dispatch + focus read | Meta+Backspace |
| 31.1 | 2 | Key dispatch + focus read | Escape |
| 31.1 | 3 | Key dispatch + focus read | Enter |
| 30.1 | 4 | Key dispatch + focus read | Enter |
| 30.0 | 4 | Key dispatch + focus read | Enter |
| 29.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 29.5 | 4 | Key dispatch + focus read | n |
| 29.5 | 1 | Key dispatch + focus read | Meta+k |
| 29.3 | 3 | Key dispatch + focus read | Enter |
| 29.0 | 2 | Key dispatch + focus read | Enter |
| 28.9 | 4 | Key dispatch + focus read | Enter |
| 28.6 | 4 | Key dispatch + focus read | Meta+Shift+a |
| 28.4 | 4 | Key dispatch + focus read | n |
| 28.3 | 1 | Key dispatch + focus read | Meta+k |
| 28.0 | 4 | Key dispatch + focus read | Enter |
| 28.0 | 1 | Key dispatch + focus read | Enter |
| 27.9 | 1 | Key dispatch + focus read | Meta+Digit1 |
| 27.8 | 3 | Key dispatch + focus read | n |
| 27.6 | 4 | Key dispatch + focus read | Meta+k |
| 27.4 | 4 | Key dispatch + focus read | ArrowDown |
| 27.3 | 4 | Key dispatch + focus read | Meta+k |
| 27.2 | 2 | Key dispatch + focus read | n |
| 27.0 | 3 | Key dispatch + focus read | Enter |
| 26.9 | 1 | Key dispatch + focus read | Meta+k |
| 26.7 | 2 | Key dispatch + focus read | Enter |
| 26.6 | 3 | Key dispatch + focus read | Escape |
| 26.5 | 4 | Key dispatch + focus read | Enter |
| 26.3 | 4 | Key dispatch + focus read | Enter |
| 26.3 | 4 | Key dispatch + focus read | Meta+k |
| 26.2 | 4 | Key dispatch + focus read | Enter |
| 26.1 | 4 | Key dispatch + focus read | Enter |
| 25.9 | 4 | Key dispatch + focus read | Enter |
| 25.7 | 4 | Key dispatch + focus read | Alt+Tab |
| 24.5 | 4 | Key dispatch + focus read | Escape |
| 24.4 | 4 | Key dispatch + focus read | Enter |
| 24.3 | 1 | Key dispatch + focus read | Escape |
| 24.2 | 4 | Key dispatch + focus read | Meta+k |
| 23.7 | 4 | Key dispatch + focus read | Meta+k |
| 23.6 | 3 | Key dispatch + focus read | Enter |
| 23.3 | 1 | Key dispatch + focus read | Enter |
| 23.2 | 1 | Key dispatch + focus read | Meta+Period |
| 23.1 | 1 | Key dispatch + focus read | Enter |
| 23.1 | 2 | Key dispatch + focus read | Enter |
| 22.9 | 4 | Key dispatch + focus read | Meta+f |
| 22.9 | 3 | Key dispatch + focus read | Meta+k |
| 22.8 | 4 | Key dispatch + focus read | n |
| 22.7 | 2 | Key dispatch + focus read | Meta+k |
| 22.3 | 4 | Key dispatch + focus read | Enter |
| 22.2 | 2 | Key dispatch + focus read | Meta+k |
| 22.1 | 4 | Key dispatch + focus read | Escape |
| 21.9 | 3 | Key dispatch + focus read | Meta+k |
| 21.8 | 4 | Key dispatch + focus read | Enter |
| 21.8 | 2 | Key dispatch + focus read | Enter |
| 21.8 | 4 | Key dispatch + focus read | Meta+k |
| 21.7 | 4 | Key dispatch + focus read | Control+Enter |
| 21.6 | 4 | Key dispatch + focus read | Enter |
| 21.5 | 4 | Key dispatch + focus read | Escape |
| 21.5 | 1 | Key dispatch + focus read | Escape |
| 21.4 | 4 | Key dispatch + focus read | Meta+k |
| 20.7 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 20.4 | 2 | Key dispatch + focus read | 3 |
| 20.2 | 4 | Key dispatch + focus read | Meta+k |
| 20.1 | 3 | Key dispatch + focus read | Control+Enter |
| 20.1 | 4 | Key dispatch + focus read | Escape |
| 19.9 | 2 | Key dispatch + focus read | Meta+Backspace |
| 19.9 | 1 | Key dispatch + focus read | Meta+Comma |
| 19.8 | 4 | Key dispatch + focus read | h |
| 19.8 | 1 | Key dispatch + focus read | Control+Enter |
| 19.7 | 3 | Key dispatch + focus read | 3 |
| 19.5 | 4 | Key dispatch + focus read | Meta+z |
| 19.4 | 2 | Key dispatch + focus read | 3 |
| 19.3 | 3 | Key dispatch + focus read | n |
| 19.3 | 3 | Key dispatch + focus read | Enter |
| 19.2 | 3 | Key dispatch + focus read | Meta+k |
| 19.2 | 4 | Key dispatch + focus read | Enter |
| 19.1 | 4 | Key dispatch + focus read | Home |
| 18.9 | 2 | Key dispatch + focus read | Meta+l |
| 18.6 | 1 | Key dispatch + focus read | Alt+Tab |
| 18.6 | 1 | Key dispatch + focus read | Meta+k |
| 18.6 | 4 | Key dispatch + focus read | Meta+k |
| 18.6 | 3 | Key dispatch + focus read | Meta+Shift+a |
| 18.2 | 2 | Key dispatch + focus read | Enter |
| 18.1 | 4 | Key dispatch + focus read | Enter |
| 18.1 | 4 | Key dispatch + focus read | Escape |
| 18.0 | 3 | Key dispatch + focus read | 2 |
| 17.9 | 4 | Key dispatch + focus read | Enter |
| 17.8 | 1 | Key dispatch + focus read | h |
| 17.7 | 1 | Key dispatch + focus read | Enter |
| 17.6 | 2 | Key dispatch + focus read | Meta+Shift+Enter |
| 17.6 | 4 | Key dispatch + focus read | Enter |
| 17.2 | 3 | Key dispatch + focus read | Enter |
| 17.1 | 1 | Key dispatch + focus read | Enter |
| 17.1 | 2 | Key dispatch + focus read | Meta+k |
| 16.9 | 4 | UI endpoint | Read: retry failed note save |
| 16.8 | 4 | Key dispatch + focus read | Meta+k |
| 16.8 | 3 | Key dispatch + focus read | Escape |
| 16.7 | 1 | Key dispatch + focus read | Meta+l |
| 16.6 | 3 | Key dispatch + focus read | Meta+z |
| 16.6 | 4 | Key dispatch + focus read | n |
| 16.5 | 1 | Key dispatch + focus read | Meta+Backspace |
| 16.2 | 1 | Key dispatch + focus read | Meta+k |
| 15.9 | 4 | Key dispatch + focus read | n |
| 15.9 | 4 | Key dispatch + focus read | Alt+Tab |
| 15.9 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 15.7 | 4 | Key dispatch + focus read | Meta+k |
| 15.5 | 4 | Key dispatch + focus read | Alt+Tab |
| 15.5 | 4 | Key dispatch + focus read | n |
| 15.4 | 4 | Key dispatch + focus read | Enter |
| 15.3 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 15.3 | 1 | Key dispatch + focus read | Meta+z |
| 15.0 | 3 | Key dispatch + focus read | Meta+k |
| 15.0 | 3 | Key dispatch + focus read | Escape |
| 15.0 | 2 | Key dispatch + focus read | Meta+Shift+z |
| 15.0 | 3 | Key dispatch + focus read | Enter |
| 15.0 | 2 | Key dispatch + focus read | Meta+f |
| 15.0 | 3 | Key dispatch + focus read | Meta+Shift+z |
| 14.9 | 4 | Key dispatch + focus read | Meta+k |
| 14.9 | 1 | Key dispatch + focus read | ArrowDown |
| 14.7 | 4 | Key dispatch + focus read | Alt+Tab |
| 14.7 | 3 | Key dispatch + focus read | h |
| 14.6 | 4 | Key dispatch + focus read | n |
| 14.6 | 3 | Key dispatch + focus read | n |
| 14.6 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 14.5 | 4 | Key dispatch + focus read | Escape |
| 14.5 | 2 | Key dispatch + focus read | Meta+k |
| 14.2 | 4 | Key dispatch + focus read | Alt+Tab |
| 14.2 | 3 | Key dispatch + focus read | Alt+Tab |
| 14.2 | 3 | Key dispatch + focus read | Enter |
| 14.1 | 4 | Key dispatch + focus read | ArrowDown |
| 14.1 | 4 | Key dispatch + focus read | Enter |
| 14.1 | 4 | Key dispatch + focus read | Meta+k |
| 14.1 | 2 | Key dispatch + focus read | Enter |
| 13.9 | 2 | Key dispatch + focus read | Enter |
| 13.9 | 4 | Key dispatch + focus read | Enter |
| 13.9 | 4 | Key dispatch + focus read | Enter |
| 13.9 | 2 | Key dispatch + focus read | Meta+n |
| 13.8 | 3 | Key dispatch + focus read | Enter |
| 13.7 | 2 | Key dispatch + focus read | Meta+Backspace |
| 13.5 | 1 | Key dispatch + focus read | Meta+k |
| 13.4 | 1 | Key dispatch + focus read | Meta+Enter |
| 13.4 | 1 | Key dispatch + focus read | Escape |
| 13.3 | 3 | Key dispatch + focus read | Meta+Shift+z |
| 13.2 | 4 | Key dispatch + focus read | Meta+k |
| 13.2 | 4 | Key dispatch + focus read | Meta+k |
| 13.2 | 4 | Key dispatch + focus read | Alt+Tab |
| 13.1 | 4 | Key dispatch + focus read | Meta+k |
| 13.0 | 4 | Key dispatch + focus read | n |
| 12.9 | 1 | Key dispatch + focus read | 1 |
| 12.8 | 4 | Key dispatch + focus read | Enter |
| 12.8 | 2 | Key dispatch + focus read | Enter |
| 12.8 | 1 | Key dispatch + focus read | Escape |
| 12.8 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 12.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 12.8 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 12.7 | 2 | Key dispatch + focus read | Meta+z |
| 12.7 | 1 | Key dispatch + focus read | ArrowDown |
| 12.7 | 4 | Key dispatch + focus read | Escape |
| 12.6 | 4 | Key dispatch + focus read | Meta+k |
| 12.5 | 4 | Key dispatch + focus read | Meta+k |
| 12.5 | 4 | Key dispatch + focus read | Meta+k |
| 12.5 | 4 | Key dispatch + focus read | Meta+Backspace |
| 12.5 | 4 | Key dispatch + focus read | Meta+Alt+p |
| 12.5 | 4 | Key dispatch + focus read | Meta+k |
| 12.4 | 4 | Key dispatch + focus read | Alt+Tab |
| 12.3 | 4 | Key dispatch + focus read | Meta+l |
| 12.3 | 4 | Key dispatch + focus read | 3 |
| 12.1 | 3 | Key dispatch + focus read | Meta+Alt+p |
| 12.1 | 4 | Key dispatch + focus read | Enter |
| 12.0 | 3 | Key dispatch + focus read | Meta+Shift+z |
| 11.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 11.9 | 1 | Key dispatch + focus read | Escape |
| 11.8 | 4 | Key dispatch + focus read | Meta+z |
| 11.8 | 4 | Key dispatch + focus read | Enter |
| 11.7 | 2 | Key dispatch + focus read | Alt+Tab |
| 11.7 | 2 | Key dispatch + focus read | Meta+Enter |
| 11.7 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 11.7 | 3 | Key dispatch + focus read | Alt+Tab |
| 11.6 | 4 | Key dispatch + focus read | n |
| 11.6 | 2 | Key dispatch + focus read | Alt+Tab |
| 11.5 | 4 | Key dispatch + focus read | Escape |
| 11.4 | 3 | Key dispatch + focus read | Meta+z |
| 11.4 | 3 | Key dispatch + focus read | Meta+Shift+z |
| 11.3 | 1 | Key dispatch + focus read | Backspace |
| 11.3 | 4 | Key dispatch + focus read | Meta+z |
| 11.3 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 11.2 | 3 | Key dispatch + focus read | Alt+Tab |
| 11.2 | 1 | Key dispatch + focus read | Meta+Shift+z |
| 11.2 | 3 | Key dispatch + focus read | Enter |
| 11.2 | 2 | UI endpoint | Add: submit text to dialog closed |
| 11.1 | 4 | Key dispatch + focus read | Meta+z |
| 11.1 | 4 | Key dispatch + focus read | Escape |
| 11.1 | 4 | Key dispatch + focus read | n |
| 11.1 | 2 | Key dispatch + focus read | Alt+Tab |
| 11.0 | 4 | Key dispatch + focus read | Escape |
| 11.0 | 4 | Key dispatch + focus read | Alt+Tab |
| 11.0 | 4 | Key dispatch + focus read | ArrowRight |
| 10.9 | 2 | Key dispatch + focus read | 3 |
| 10.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 10.9 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 10.8 | 3 | Key dispatch + focus read | Escape |
| 10.7 | 3 | Key dispatch + focus read | Enter |
| 10.7 | 4 | Key dispatch + focus read | Alt+Tab |
| 10.7 | 1 | Key dispatch + focus read | e |
| 10.7 | 3 | Key dispatch + focus read | Escape |
| 10.7 | 4 | Key dispatch + focus read | Enter |
| 10.7 | 4 | Key dispatch + focus read | n |
| 10.6 | 4 | Key dispatch + focus read | Enter |
| 10.5 | 3 | Key dispatch + focus read | Alt+Tab |
| 10.5 | 4 | Key dispatch + focus read | Alt+Tab |
| 10.5 | 1 | Key dispatch + focus read | ArrowDown |
| 10.5 | 3 | Key dispatch + focus read | Enter |
| 10.5 | 2 | Key dispatch + focus read | Alt+Tab |
| 10.5 | 1 | Key dispatch + focus read | Escape |
| 10.5 | 4 | Key dispatch + focus read | Alt+Tab |
| 10.4 | 3 | Key dispatch + focus read | Meta+z |
| 10.4 | 3 | Key dispatch + focus read | Escape |
| 10.3 | 4 | Key dispatch + focus read | Alt+Tab |
| 10.3 | 4 | Key dispatch + focus read | Alt+Tab |
| 10.3 | 1 | Key dispatch + focus read | n |
| 10.3 | 1 | Key dispatch + focus read | 3 |
| 10.2 | 2 | Key dispatch + focus read | Escape |
| 10.1 | 2 | Key dispatch + focus read | Alt+Tab |
| 10.0 | 4 | Key dispatch + focus read | Meta+z |
| 10.0 | 2 | Key dispatch + focus read | Escape |
| 9.9 | 3 | Key dispatch + focus read | Meta+z |
| 9.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 9.9 | 1 | Key dispatch + focus read | Alt+Tab |
| 9.8 | 3 | Key dispatch + focus read | Alt+Tab |
| 9.8 | 4 | Key dispatch + focus read | n |
| 9.8 | 4 | Key dispatch + focus read | Meta+ArrowDown |
| 9.8 | 3 | Key dispatch + focus read | Meta+z |
| 9.8 | 3 | Key dispatch + focus read | Meta+z |
| 9.8 | 4 | Key dispatch + focus read | Enter |
| 9.7 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 9.7 | 4 | Key dispatch + focus read | n |
| 9.6 | 2 | Key dispatch + focus read | Alt+Tab |
| 9.6 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 9.6 | 4 | Key dispatch + focus read | e |
| 9.6 | 4 | Key dispatch + focus read | Enter |
| 9.6 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 9.5 | 2 | Key dispatch + focus read | Alt+Tab |
| 9.5 | 3 | Key dispatch + focus read | Alt+Tab |
| 9.5 | 4 | Key dispatch + focus read | Meta+z |
| 9.4 | 3 | Key dispatch + focus read | Meta+Shift+z |
| 9.4 | 3 | Key dispatch + focus read | Meta+Shift+z |
| 9.4 | 2 | Key dispatch + focus read | Enter |
| 9.4 | 1 | Key dispatch + focus read | m |
| 9.4 | 2 | Key dispatch + focus read | Enter |
| 9.3 | 2 | Key dispatch + focus read | Alt+Tab |
| 9.3 | 4 | Key dispatch + focus read | Alt+Tab |
| 9.2 | 4 | Key dispatch + focus read | 3 |
| 9.2 | 3 | Key dispatch + focus read | Meta+z |
| 9.2 | 3 | Key dispatch + focus read | Meta+z |
| 9.2 | 2 | Key dispatch + focus read | Alt+Tab |
| 9.2 | 4 | Key dispatch + focus read | Meta+z |
| 9.1 | 4 | Key dispatch + focus read | Meta+z |
| 9.1 | 2 | Key dispatch + focus read | Enter |
| 9.1 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 9.1 | 3 | Key dispatch + focus read | Meta+Shift+z |
| 9.1 | 2 | Key dispatch + focus read | Enter |
| 9.1 | 4 | Key dispatch + focus read | Escape |
| 9.1 | 2 | Key dispatch + focus read | Alt+Tab |
| 9.1 | 4 | Key dispatch + focus read | Meta+z |
| 9.0 | 2 | Key dispatch + focus read | Backspace |
| 9.0 | 3 | Key dispatch + focus read | Enter |
| 9.0 | 3 | Key dispatch + focus read | Meta+Shift+z |
| 9.0 | 3 | Key dispatch + focus read | Meta+z |
| 9.0 | 3 | Key dispatch + focus read | Meta+Shift+z |
| 9.0 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 9.0 | 3 | Key dispatch + focus read | Meta+z |
| 8.9 | 3 | Key dispatch + focus read | Meta+z |
| 8.9 | 4 | Key dispatch + focus read | Alt+Tab |
| 8.9 | 2 | Key dispatch + focus read | Enter |
| 8.9 | 4 | Key dispatch + focus read | ArrowRight |
| 8.8 | 4 | Key dispatch + focus read | Escape |
| 8.8 | 1 | Key dispatch + focus read | Escape |
| 8.8 | 4 | Key dispatch + focus read | Escape |
| 8.8 | 2 | Key dispatch + focus read | Enter |
| 8.7 | 4 | Key dispatch + focus read | Enter |
| 8.7 | 4 | Key dispatch + focus read | ArrowDown |
| 8.7 | 1 | Key dispatch + focus read | Shift+ArrowDown |
| 8.6 | 2 | Key dispatch + focus read | Meta+Enter |
| 8.6 | 4 | Key dispatch + focus read | Meta+Alt+r |
| 8.6 | 3 | Key dispatch + focus read | ArrowDown |
| 8.6 | 4 | Key dispatch + focus read | Meta+z |
| 8.6 | 2 | Key dispatch + focus read | Escape |
| 8.5 | 2 | Key dispatch + focus read | Alt+Tab |
| 8.5 | 4 | Key dispatch + focus read | Enter |
| 8.5 | 2 | Key dispatch + focus read | Alt+Tab |
| 8.5 | 2 | Key dispatch + focus read | Escape |
| 8.5 | 2 | Key dispatch + focus read | ArrowRight |
| 8.4 | 4 | Key dispatch + focus read | ArrowDown |
| 8.4 | 4 | Key dispatch + focus read | Meta+z |
| 8.4 | 3 | Key dispatch + focus read | Alt+Tab |
| 8.4 | 4 | Key dispatch + focus read | Enter |
| 8.4 | 4 | Key dispatch + focus read | Meta+z |
| 8.4 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 8.3 | 3 | Key dispatch + focus read | Meta+Shift+z |
| 8.3 | 4 | Key dispatch + focus read | Escape |
| 8.3 | 2 | Key dispatch + focus read | Alt+Tab |
| 8.3 | 2 | Key dispatch + focus read | Alt+Tab |
| 8.2 | 4 | Key dispatch + focus read | Meta+z |
| 8.2 | 3 | Key dispatch + focus read | Alt+Tab |
| 8.2 | 4 | Key dispatch + focus read | Alt+Tab |
| 8.1 | 4 | Key dispatch + focus read | Alt+Tab |
| 8.1 | 2 | Key dispatch + focus read | Alt+Tab |
| 8.1 | 4 | Key dispatch + focus read | Escape |
| 8.1 | 4 | Key dispatch + focus read | Alt+Tab |
| 8.0 | 4 | Key dispatch + focus read | Meta+z |
| 8.0 | 1 | Key dispatch + focus read | Meta+f |
| 8.0 | 4 | Key dispatch + focus read | Alt+Tab |
| 7.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.9 | 4 | Key dispatch + focus read | Alt+Tab |
| 7.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.8 | 4 | Key dispatch + focus read | Enter |
| 7.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.7 | 2 | Key dispatch + focus read | 3 |
| 7.7 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.7 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.7 | 3 | Key dispatch + focus read | Meta+Shift+z |
| 7.6 | 1 | Key dispatch + focus read | ArrowDown |
| 7.6 | 1 | Key dispatch + focus read | ArrowDown |
| 7.6 | 4 | Key dispatch + focus read | ArrowDown |
| 7.6 | 2 | Key dispatch + focus read | 2 |
| 7.6 | 2 | Key dispatch + focus read | Escape |
| 7.6 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.6 | 4 | Key dispatch + focus read | Enter |
| 7.5 | 4 | Key dispatch + focus read | Escape |
| 7.4 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.4 | 4 | Key dispatch + focus read | ArrowDown |
| 7.4 | 4 | Key dispatch + focus read | Alt+Tab |
| 7.3 | 4 | Key dispatch + focus read | Escape |
| 7.3 | 2 | Key dispatch + focus read | Enter |
| 7.3 | 3 | Key dispatch + focus read | Alt+Tab |
| 7.3 | 4 | Key dispatch + focus read | Alt+Tab |
| 7.3 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.3 | 2 | Key dispatch + focus read | 2 |
| 7.3 | 4 | Key dispatch + focus read | ArrowDown |
| 7.2 | 2 | Key dispatch + focus read | Enter |
| 7.2 | 2 | Key dispatch + focus read | Enter |
| 7.2 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.2 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.1 | 4 | Key dispatch + focus read | Alt+Tab |
| 7.1 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.1 | 4 | Key dispatch + focus read | Meta+z |
| 7.0 | 2 | Key dispatch + focus read | Alt+Tab |
| 7.0 | 3 | Key dispatch + focus read | 3 |
| 6.9 | 3 | Key dispatch + focus read | Alt+Tab |
| 6.9 | 4 | Key dispatch + focus read | n |
| 6.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 6.8 | 3 | Key dispatch + focus read | Alt+Tab |
| 6.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 6.8 | 2 | Key dispatch + focus read | Enter |
| 6.8 | 2 | Key dispatch + focus read | Enter |
| 6.8 | 3 | Key dispatch + focus read | Alt+Tab |
| 6.8 | 4 | Key dispatch + focus read | Meta+Quote |
| 6.7 | 4 | Key dispatch + focus read | ArrowRight |
| 6.7 | 2 | Key dispatch + focus read | Enter |
| 6.7 | 2 | Key dispatch + focus read | Enter |
| 6.7 | 4 | Key dispatch + focus read | Enter |
| 6.6 | 1 | Key dispatch + focus read | Escape |
| 6.6 | 3 | Key dispatch + focus read | Alt+Tab |
| 6.6 | 2 | Key dispatch + focus read | ArrowRight |
| 6.6 | 4 | Key dispatch + focus read | Meta+ArrowDown |
| 6.6 | 1 | Key dispatch + focus read | Escape |
| 6.6 | 3 | Key dispatch + focus read | ArrowDown |
| 6.6 | 3 | Key dispatch + focus read | Escape |
| 6.5 | 1 | Key dispatch + focus read | ArrowDown |
| 6.5 | 3 | Key dispatch + focus read | Enter |
| 6.5 | 1 | Key dispatch + focus read | ArrowRight |
| 6.4 | 4 | Key dispatch + focus read | Meta+Alt+r |
| 6.3 | 3 | Key dispatch + focus read | ArrowRight |
| 6.3 | 4 | Key dispatch + focus read | ArrowDown |
| 6.3 | 4 | Key dispatch + focus read | Meta+z |
| 6.3 | 4 | Key dispatch + focus read | Enter |
| 6.3 | 4 | Key dispatch + focus read | Meta+z |
| 6.2 | 4 | Key dispatch + focus read | ArrowDown |
| 6.2 | 1 | Key dispatch + focus read | Shift+ArrowDown |
| 6.2 | 2 | Key dispatch + focus read | Alt+Tab |
| 6.2 | 3 | Key dispatch + focus read | Alt+Tab |
| 6.2 | 4 | Key dispatch + focus read | Alt+Tab |
| 6.2 | 1 | Key dispatch + focus read | Enter |
| 6.2 | 4 | Key dispatch + focus read | Alt+Tab |
| 6.2 | 2 | Key dispatch + focus read | Alt+Tab |
| 6.1 | 1 | Key dispatch + focus read | Escape |
| 6.1 | 4 | Key dispatch + focus read | Enter |
| 6.1 | 4 | Key dispatch + focus read | ArrowDown |
| 6.0 | 3 | Key dispatch + focus read | Alt+Tab |
| 6.0 | 4 | Key dispatch + focus read | Alt+Tab |
| 6.0 | 2 | Key dispatch + focus read | Enter |
| 5.9 | 1 | Key dispatch + focus read | Escape |
| 5.9 | 3 | Key dispatch + focus read | Meta+ArrowDown |
| 5.9 | 4 | Key dispatch + focus read | Alt+Tab |
| 5.9 | 1 | Key dispatch + focus read | Enter |
| 5.8 | 4 | Key dispatch + focus read | Enter |
| 5.8 | 4 | Key dispatch + focus read | Enter |
| 5.8 | 1 | Key dispatch + focus read | Enter |
| 5.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 5.8 | 1 | Key dispatch + focus read | Escape |
| 5.8 | 4 | Key dispatch + focus read | Alt+Tab |
| 5.8 | 4 | Key dispatch + focus read | 3 |
| 5.7 | 4 | Key dispatch + focus read | End |
| 5.7 | 2 | Key dispatch + focus read | Enter |
| 5.7 | 4 | Key dispatch + focus read | Meta+ArrowDown |
| 5.7 | 1 | Key dispatch + focus read | Enter |
| 5.7 | 2 | Key dispatch + focus read | Enter |
| 5.7 | 4 | Key dispatch + focus read | Alt+Tab |
| 5.7 | 2 | Key dispatch + focus read | Alt+Tab |
| 5.6 | 4 | Key dispatch + focus read | Alt+Tab |
| 5.6 | 2 | Key dispatch + focus read | Alt+Tab |
| 5.6 | 2 | Key dispatch + focus read | Alt+Tab |
| 5.6 | 4 | Key dispatch + focus read | Enter |
| 5.6 | 2 | Key dispatch + focus read | Enter |
| 5.6 | 2 | Key dispatch + focus read | Alt+Tab |
| 5.6 | 4 | Key dispatch + focus read | 2 |
| 5.5 | 1 | Key dispatch + focus read | Enter |
| 5.5 | 1 | Key dispatch + focus read | Meta+BracketLeft |
| 5.5 | 4 | Key dispatch + focus read | Escape |
| 5.5 | 2 | Key dispatch + focus read | Shift+Enter |
| 5.5 | 4 | Key dispatch + focus read | Alt+Tab |
| 5.4 | 3 | Key dispatch + focus read | Alt+Tab |
| 5.4 | 2 | Key dispatch + focus read | Alt+Tab |
| 5.4 | 1 | Key dispatch + focus read | Meta+Enter |
| 5.4 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 5.3 | 2 | Key dispatch + focus read | Alt+Tab |
| 5.3 | 4 | Key dispatch + focus read | Enter |
| 5.3 | 1 | Key dispatch + focus read | Meta+ArrowRight |
| 5.3 | 2 | Key dispatch + focus read | Enter |
| 5.3 | 4 | Key dispatch + focus read | Meta+Shift+a |
| 5.2 | 3 | Key dispatch + focus read | Enter |
| 5.2 | 4 | Key dispatch + focus read | Alt+Tab |
| 5.2 | 1 | Key dispatch + focus read | Tab |
| 5.2 | 4 | Key dispatch + focus read | Alt+Tab |
| 5.2 | 2 | Key dispatch + focus read | Alt+Tab |
| 5.1 | 2 | Key dispatch + focus read | Alt+Tab |
| 5.1 | 2 | Key dispatch + focus read | Alt+Tab |
| 5.1 | 3 | Key dispatch + focus read | Escape |
| 5.1 | 1 | Key dispatch + focus read | Meta+Enter |
| 5.0 | 4 | Key dispatch + focus read | Alt+Tab |
| 5.0 | 4 | Key dispatch + focus read | Enter |
| 5.0 | 1 | Key dispatch + focus read | Alt+Tab |
| 5.0 | 2 | Key dispatch + focus read | Alt+Tab |
| 5.0 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 5.0 | 2 | Key dispatch + focus read | Escape |
| 4.9 | 4 | Key dispatch + focus read | Alt+Tab |
| 4.9 | 2 | Key dispatch + focus read | Escape |
| 4.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 4.8 | 1 | Key dispatch + focus read | Escape |
| 4.8 | 2 | Key dispatch + focus read | Enter |
| 4.8 | 4 | Key dispatch + focus read | Enter |
| 4.8 | 4 | Key dispatch + focus read | Meta+f |
| 4.8 | 4 | Key dispatch + focus read | Tab |
| 4.8 | 2 | Key dispatch + focus read | Enter |
| 4.8 | 2 | Key dispatch + focus read | Enter |
| 4.7 | 2 | Key dispatch + focus read | Escape |
| 4.7 | 3 | Key dispatch + focus read | Meta+Alt+r |
| 4.6 | 1 | Key dispatch + focus read | Escape |
| 4.6 | 2 | Key dispatch + focus read | Enter |
| 4.6 | 2 | Key dispatch + focus read | Alt+Tab |
| 4.6 | 4 | Key dispatch + focus read | Escape |
| 4.6 | 2 | Key dispatch + focus read | Enter |
| 4.5 | 2 | Key dispatch + focus read | Enter |
| 4.5 | 4 | Key dispatch + focus read | Escape |
| 4.5 | 1 | Key dispatch + focus read | Meta+ArrowDown |
| 4.5 | 1 | Key dispatch + focus read | ArrowRight |
| 4.5 | 2 | Key dispatch + focus read | Alt+Tab |
| 4.4 | 2 | Key dispatch + focus read | Alt+Tab |
| 4.3 | 3 | Key dispatch + focus read | Alt+Tab |
| 4.3 | 1 | Key dispatch + focus read | Alt+Tab |
| 4.3 | 2 | Key dispatch + focus read | Alt+Tab |
| 4.2 | 2 | Key dispatch + focus read | Alt+Tab |
| 4.2 | 4 | Key dispatch + focus read | Escape |
| 4.2 | 2 | Key dispatch + focus read | Enter |
| 4.2 | 1 | Key dispatch + focus read | Meta+End |
| 4.2 | 2 | Key dispatch + focus read | ArrowRight |
| 4.2 | 4 | Key dispatch + focus read | Alt+Tab |
| 4.2 | 4 | Key dispatch + focus read | Meta+Alt+p |
| 4.1 | 1 | Key dispatch + focus read | Alt+Tab |
| 4.1 | 3 | Key dispatch + focus read | Meta+z |
| 4.1 | 2 | Key dispatch + focus read | Alt+Tab |
| 4.1 | 2 | Key dispatch + focus read | Enter |
| 4.1 | 4 | Key dispatch + focus read | End |
| 4.1 | 4 | Key dispatch + focus read | Escape |
| 4.1 | 1 | Key dispatch + focus read | Enter |
| 4.1 | 2 | Key dispatch + focus read | Alt+Tab |
| 4.0 | 1 | Key dispatch + focus read | Enter |
| 4.0 | 2 | Key dispatch + focus read | Shift+Enter |
| 4.0 | 2 | Key dispatch + focus read | Alt+Tab |
| 3.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 3.9 | 2 | Key dispatch + focus read | Enter |
| 3.9 | 1 | Key dispatch + focus read | Enter |
| 3.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 3.9 | 2 | Key dispatch + focus read | Enter |
| 3.8 | 1 | Key dispatch + focus read | Enter |
| 3.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 3.7 | 1 | Key dispatch + focus read | Enter |
| 3.7 | 2 | Key dispatch + focus read | Enter |
| 3.7 | 2 | Key dispatch + focus read | Meta+Enter |
| 3.7 | 4 | Key dispatch + focus read | Enter |
| 3.7 | 2 | Key dispatch + focus read | Shift+Enter |
| 3.7 | 2 | Key dispatch + focus read | ArrowDown |
| 3.7 | 2 | Key dispatch + focus read | Enter |
| 3.7 | 2 | Key dispatch + focus read | Meta+Enter |
| 3.7 | 2 | Key dispatch + focus read | Enter |
| 3.7 | 4 | Key dispatch + focus read | Meta+ArrowDown |
| 3.6 | 4 | Key dispatch + focus read | Enter |
| 3.6 | 2 | Key dispatch + focus read | ArrowDown |
| 3.6 | 2 | Key dispatch + focus read | Enter |
| 3.6 | 1 | Key dispatch + focus read | Enter |
| 3.6 | 1 | Key dispatch + focus read | Enter |
| 3.5 | 4 | Key dispatch + focus read | Alt+Tab |
| 3.5 | 2 | Key dispatch + focus read | Alt+Tab |
| 3.5 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 3.4 | 3 | Key dispatch + focus read | Escape |
| 3.4 | 2 | Key dispatch + focus read | Alt+Tab |
| 3.4 | 2 | Key dispatch + focus read | Shift+Enter |
| 3.4 | 2 | Key dispatch + focus read | Enter |
| 3.4 | 2 | Key dispatch + focus read | Meta+BracketRight |
| 3.4 | 1 | Key dispatch + focus read | ArrowDown |
| 3.3 | 2 | Key dispatch + focus read | Alt+Tab |
| 3.3 | 4 | Key dispatch + focus read | Meta+a |
| 3.3 | 2 | Key dispatch + focus read | Meta+ArrowDown |
| 3.3 | 2 | Key dispatch + focus read | Enter |
| 3.2 | 2 | Key dispatch + focus read | Alt+Tab |
| 3.2 | 2 | Key dispatch + focus read | Alt+Tab |
| 3.2 | 4 | Key dispatch + focus read | Meta+z |
| 3.2 | 3 | Key dispatch + focus read | Meta+Shift+z |
| 3.2 | 4 | Key dispatch + focus read | Tab |
| 3.2 | 2 | Key dispatch + focus read | ArrowRight |
| 3.1 | 2 | Key dispatch + focus read | Alt+Tab |
| 3.1 | 2 | Key dispatch + focus read | Tab |
| 3.1 | 1 | Key dispatch + focus read | Enter |
| 3.1 | 2 | Key dispatch + focus read | Enter |
| 3.1 | 2 | Key dispatch + focus read | Enter |
| 3.1 | 2 | Key dispatch + focus read | ArrowDown |
| 3.1 | 4 | Key dispatch + focus read | Meta+Shift+a |
| 3.0 | 2 | Key dispatch + focus read | Shift+Enter |
| 3.0 | 2 | Key dispatch + focus read | ArrowDown |
| 3.0 | 2 | Key dispatch + focus read | Tab |
| 3.0 | 2 | Key dispatch + focus read | Enter |
| 3.0 | 3 | Key dispatch + focus read | Tab |
| 2.9 | 4 | Key dispatch + focus read | Meta+z |
| 2.9 | 2 | Key dispatch + focus read | Enter |
| 2.9 | 3 | Key dispatch + focus read | Meta+a |
| 2.9 | 2 | Key dispatch + focus read | Enter |
| 2.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.9 | 2 | Key dispatch + focus read | Shift+Enter |
| 2.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.9 | 2 | Key dispatch + focus read | Enter |
| 2.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.9 | 2 | Key dispatch + focus read | ArrowDown |
| 2.8 | 4 | Key dispatch + focus read | Meta+z |
| 2.8 | 4 | Key dispatch + focus read | Meta+z |
| 2.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.8 | 2 | Key dispatch + focus read | Meta+ArrowDown |
| 2.8 | 4 | Key dispatch + focus read | 3 |
| 2.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.7 | 1 | Key dispatch + focus read | ArrowDown |
| 2.7 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.7 | 4 | Key dispatch + focus read | Escape |
| 2.7 | 4 | Key dispatch + focus read | Meta+z |
| 2.7 | 2 | Key dispatch + focus read | Enter |
| 2.7 | 2 | Key dispatch + focus read | Enter |
| 2.7 | 2 | Key dispatch + focus read | Enter |
| 2.7 | 4 | Key dispatch + focus read | Escape |
| 2.7 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.7 | 2 | Key dispatch + focus read | Meta+Enter |
| 2.7 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.6 | 1 | Key dispatch + focus read | Enter |
| 2.6 | 1 | Key dispatch + focus read | Enter |
| 2.6 | 1 | Key dispatch + focus read | Meta+ArrowDown |
| 2.6 | 1 | Key dispatch + focus read | Shift+ArrowDown |
| 2.6 | 2 | Key dispatch + focus read | Meta+ArrowDown |
| 2.6 | 1 | Key dispatch + focus read | Tab |
| 2.6 | 2 | Key dispatch + focus read | Enter |
| 2.5 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 2.5 | 4 | Key dispatch + focus read | ArrowDown |
| 2.5 | 2 | Key dispatch + focus read | Enter |
| 2.4 | 1 | Key dispatch + focus read | Shift+Enter |
| 2.4 | 1 | Key dispatch + focus read | Meta+BracketRight |
| 2.4 | 2 | Key dispatch + focus read | Meta+ArrowDown |
| 2.4 | 2 | Key dispatch + focus read | Enter |
| 2.4 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.4 | 2 | Key dispatch + focus read | ArrowRight |
| 2.4 | 2 | Key dispatch + focus read | ArrowRight |
| 2.4 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.4 | 4 | Key dispatch + focus read | Meta+Shift+z |
| 2.3 | 2 | Key dispatch + focus read | ArrowDown |
| 2.3 | 2 | Key dispatch + focus read | Tab |
| 2.3 | 4 | Key dispatch + focus read | Alt+Tab |
| 2.3 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.2 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.2 | 2 | Key dispatch + focus read | Enter |
| 2.2 | 2 | Key dispatch + focus read | Meta+ArrowDown |
| 2.2 | 2 | Key dispatch + focus read | Enter |
| 2.2 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.2 | 4 | Key dispatch + focus read | Escape |
| 2.2 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.1 | 2 | Key dispatch + focus read | Enter |
| 2.1 | 2 | Key dispatch + focus read | Enter |
| 2.1 | 2 | Key dispatch + focus read | Enter |
| 2.1 | 2 | Key dispatch + focus read | Enter |
| 2.1 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.1 | 2 | Key dispatch + focus read | Enter |
| 2.1 | 2 | Key dispatch + focus read | Enter |
| 2.1 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.0 | 4 | Key dispatch + focus read | Home |
| 2.0 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.0 | 2 | Key dispatch + focus read | Enter |
| 2.0 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.0 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.0 | 2 | Key dispatch + focus read | Alt+Tab |
| 2.0 | 2 | Key dispatch + focus read | Enter |
| 2.0 | 4 | Key dispatch + focus read | ArrowUp |
| 2.0 | 2 | Key dispatch + focus read | ArrowDown |
| 1.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 1.9 | 2 | Key dispatch + focus read | Meta+BracketLeft |
| 1.9 | 2 | Key dispatch + focus read | Alt+Tab |
| 1.9 | 2 | Key dispatch + focus read | ArrowRight |
| 1.9 | 2 | Key dispatch + focus read | Meta+ArrowDown |
| 1.9 | 2 | Key dispatch + focus read | Meta+ArrowDown |
| 1.9 | 1 | Key dispatch + focus read | h |
| 1.8 | 2 | Key dispatch + focus read | Meta+ArrowDown |
| 1.8 | 2 | Key dispatch + focus read | Control+Enter |
| 1.8 | 2 | Key dispatch + focus read | ArrowDown |
| 1.8 | 2 | Key dispatch + focus read | Alt+Tab |
| 1.8 | 4 | Key dispatch + focus read | Escape |
| 1.8 | 2 | Key dispatch + focus read | ArrowDown |
| 1.7 | 2 | Key dispatch + focus read | Alt+Tab |
| 1.7 | 2 | Key dispatch + focus read | Meta+ArrowDown |
| 1.7 | 4 | Key dispatch + focus read | Meta+a |
| 1.7 | 4 | Key dispatch + focus read | Meta+a |
| 1.7 | 4 | Key dispatch + focus read | Escape |
| 1.7 | 1 | Key dispatch + focus read | h |
| 1.6 | 4 | Key dispatch + focus read | ArrowDown |
| 1.6 | 2 | Key dispatch + focus read | Meta+ArrowDown |
| 1.6 | 2 | Key dispatch + focus read | ArrowRight |
| 1.5 | 2 | Key dispatch + focus read | ArrowRight |
| 1.5 | 2 | Key dispatch + focus read | ArrowRight |
| 1.5 | 2 | Key dispatch + focus read | ArrowRight |
| 1.5 | 2 | Key dispatch + focus read | ArrowRight |
| 1.4 | 4 | Key dispatch + focus read | Enter |
| 1.4 | 4 | Key dispatch + focus read | h |
| 1.4 | 2 | Key dispatch + focus read | ArrowRight |
