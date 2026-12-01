# Measured waits

Every retained measurement of at least 100 ms, plus the explicit action samples. Command durations use `performance.now()` around the existing invoke. They overlap and include background reads; do not add these as wall-clock session time. Action samples can include the stated observation pause and screenshot. Failed selector attempts are automation overhead and are excluded.

| Day | Operation | ms | Basis |
|---|---|---:|---|
| 2 | enrich 01M8S5H025VZMN3B08G12VSS76 | 107,751 | command; may overlap |
| 2 | enrich real AI plus 60s (command timing; replaced raced 40ms observation) | 107,751 | action/observation; fixed observation pause may be included |
| 2 | tutor plus queued follow-up (first 90089ms, follow-up 17128ms) | 107,261 | action/observation; fixed observation pause may be included |
| 2 | tutor Why does recalling help more than rereading? Give me one example for a video script. | 90,089 | command; may overlap |
| 2 | Ask your library plus 60s | 76,207 | action/observation; fixed observation pause may be included |
| 2 | tutor How should I practice retrieving a script from memory? | 76,161 | command; may overlap |
| 1 | reword real AI plus injected 60s | 70,534 | action/observation; fixed observation pause may be included |
| 2 | key-points 01M8S5H025VZMN3B08G12VSS76 | 24,024 | command; may overlap |
| 2 | recall 01M8S5H025VZMN3B08G12VSS76 | 18,370 | command; may overlap |
| 2 | tutor Please focus the example on recalling a script outline. | 17,128 | command; may overlap |
| 3 | grade 01M8S5SG7SVENHFK9G5XRPBJ59 | 13,724 | command; may overlap |
| 2 | check 01M8S5H025VZMN3B08G12VSS76 | 7,408 | command; may overlap |
| 2 | check 01M8S5H025VZMN3B08G12VSS76 | 6,880 | command; may overlap |
| 2 | check 01M8S5H025VZMN3B08G12VSS76 | 6,688 | command; may overlap |
| 3 | card show | 839 | command; may overlap |
| 1 | feed follow | 735 | command; may overlap |
| 3 | review 01M8R7V70N02DHJK1BK8VSRNBJ | 613 | command; may overlap |
| 2 | real readonly rating error | 591 | action/observation; fixed observation pause may be included |
| 1 phone | phone offline link Add | 520 | action/observation; fixed observation pause may be included |
| 2 | feed --refresh | 464 | command; may overlap |
| 1 | Explain missing AI | 458 | action/observation; fixed observation pause may be included |
| 3 | session end | 442 | command; may overlap |
| 3 | card set | 413 | command; may overlap |
| 2 | ls --archived | 384 | command; may overlap |
| 2 phone | phone feed retry recovery | 361 | action/observation; fixed observation pause may be included |
| 2 | chat --set | 356 | command; may overlap |
| 2 | chat --set | 355 | command; may overlap |
| 2 | ls --archived | 339 | command; may overlap |
| 2 | ls | 333 | command; may overlap |
| 1 | link import network error | 328 | action/observation; fixed observation pause may be included |
| 2 | today | 320 | command; may overlap |
| 2 | chat --set | 315 | command; may overlap |
| 2 | ls | 306 | command; may overlap |
| 2 | edit 01M8R7V5RBJM2XE1A8522K12HX | 301 | command; may overlap |
| 2 | chat --set | 300 | command; may overlap |
| 2 | ls | 300 | command; may overlap |
| 2 | today | 281 | command; may overlap |
| 2 | today | 278 | command; may overlap |
| 2 | ls | 278 | command; may overlap |
| 2 | today | 273 | command; may overlap |
| 2 | today | 270 | command; may overlap |
| 2 | notes 01M8S5H025VZMN3B08G12VSS76 | 269 | command; may overlap |
| 2 | show 01M8S5H025VZMN3B08G12VSS76 | 268 | command; may overlap |
| 2 | ls | 267 | command; may overlap |
| 2 | chat --set | 254 | command; may overlap |
| 2 | ls | 251 | command; may overlap |
| 2 | chat --set | 250 | command; may overlap |
| 2 | ls --archived | 248 | command; may overlap |
| 2 | due --start | 246 | command; may overlap |
| 2 | today | 246 | command; may overlap |
| 2 | recall 01M8S5H025VZMN3B08G12VSS76 | 245 | command; may overlap |
| 2 | highlight 01M8S5H025VZMN3B08G12VSS76 | 241 | command; may overlap |
| 2 | ls --ids | 241 | command; may overlap |
| 2 | opened 01M8S5H025VZMN3B08G12VSS76 | 240 | command; may overlap |
| 2 | chat --set | 240 | command; may overlap |
| 3 | show 01M8S5H025VZMN3B08G12VSS76 | 240 | command; may overlap |
| 2 | status 01M8S5H025VZMN3B08G12VSS76 | 239 | command; may overlap |
| 3 | today | 239 | command; may overlap |
| 3 | session end | 239 | command; may overlap |
| 2 | show 01M8R7V5RBJM2XE1A8522K12HX | 237 | command; may overlap |
| 2 | status 01M8S5H025VZMN3B08G12VSS76 | 237 | command; may overlap |
| 2 | session end | 235 | command; may overlap |
| 2 | tries --now | 234 | command; may overlap |
| 2 | chat --set | 234 | command; may overlap |
| 2 | annotate 01M8S5JTKY869Z141GHB49AT3X | 231 | command; may overlap |
| 3 | card show | 231 | command; may overlap |
| 2 | today | 230 | command; may overlap |
| 2 | notes 01M8R7V5RBJM2XE1A8522K12HX | 229 | command; may overlap |
| 2 | ls | 227 | command; may overlap |
| 2 | chat --set | 227 | command; may overlap |
| 3 | today | 225 | command; may overlap |
| 2 | status 01M8S5H025VZMN3B08G12VSS76 | 223 | command; may overlap |
| 3 | dig --ready | 221 | command; may overlap |
| 2 | chat --set | 220 | command; may overlap |
| 3 | ls --archived | 217 | command; may overlap |
| 3 | card show | 216 | command; may overlap |
| 2 | notes 01M8S5H025VZMN3B08G12VSS76 | 214 | command; may overlap |
| 3 | card show | 214 | command; may overlap |
| 3 | review 01M8S5SG7SVENHFK9G5XRPBJ59 | 214 | command; may overlap |
| 2 | show 01M8S5H025VZMN3B08G12VSS76 | 213 | command; may overlap |
| 2 | chat --set | 211 | command; may overlap |
| 2 | prequestion 01M8S5H025VZMN3B08G12VSS76 | 211 | command; may overlap |
| 2 | status 01M8S5H025VZMN3B08G12VSS76 | 211 | command; may overlap |
| 2 | show 01M8R7V5RBJM2XE1A8522K12HX | 209 | command; may overlap |
| 2 | opened 01M8R7V5RBJM2XE1A8522K12HX | 209 | command; may overlap |
| 3 | opened 01M8R7V5RBJM2XE1A8522K12HX | 209 | command; may overlap |
| 2 | ls --archived | 208 | command; may overlap |
| 2 | notes 01M8S5H025VZMN3B08G12VSS76 | 208 | command; may overlap |
| 3 | session start | 208 | command; may overlap |
| 2 | session start | 205 | command; may overlap |
| 3 | ls | 205 | command; may overlap |
| 2 | review 01M8R7V70N02DHJK1BK8VSRNBH | 203 | command; may overlap |
| 2 | tutor Why does recalling help more than rereading? Give me one example for a video script. | 203 | command; may overlap |
| 2 | chat --set | 202 | command; may overlap |
| 2 | show 01M8S5H025VZMN3B08G12VSS76 | 202 | command; may overlap |
| 2 | notes 01M8R7V5RBJM2XE1A8522K12HX | 201 | command; may overlap |
| 2 | today | 199 | command; may overlap |
| 3 | session start | 198 | command; may overlap |
| 2 | opened 01M8S5H025VZMN3B08G12VSS76 | 197 | command; may overlap |
| 3 | highlight 01M8R7V5RBJM2XE1A8522K12HX | 197 | command; may overlap |
| 3 | show 01M8R7V5REHNWVFTM0770PWBM0 | 196 | command; may overlap |
| 2 | ls --archived | 194 | command; may overlap |
| 3 | backlinks 01M8S5H025VZMN3B08G12VSS76 | 194 | command; may overlap |
| 2 | chat --set | 191 | command; may overlap |
| 2 | show 01M8R7V5RBJM2XE1A8522K12HX | 191 | command; may overlap |
| 2 | chat --set | 190 | command; may overlap |
| 2 | chat --set | 190 | command; may overlap |
| 2 | chat --set | 189 | command; may overlap |
| 2 | chat --set | 185 | command; may overlap |
| 2 | prequestion 01M8S5H025VZMN3B08G12VSS76 | 183 | command; may overlap |
| 2 | prequestion 01M8S5H025VZMN3B08G12VSS76 | 183 | command; may overlap |
| 2 | status 01M8S5H025VZMN3B08G12VSS76 | 181 | command; may overlap |
| 2 | chat --set | 181 | command; may overlap |
| 3 | tries --now | 181 | command; may overlap |
| 2 | chat --set | 180 | command; may overlap |
| 2 | show 01M8S5H025VZMN3B08G12VSS76 | 180 | command; may overlap |
| 2 | chat --set | 179 | command; may overlap |
| 2 | ls | 179 | command; may overlap |
| 2 | chat --set | 178 | command; may overlap |
| 2 | show 01M8S5H025VZMN3B08G12VSS76 | 177 | command; may overlap |
| 2 | opened 01M8S5H025VZMN3B08G12VSS76 | 177 | command; may overlap |
| 2 | chat --set | 177 | command; may overlap |
| 2 | chat --set | 174 | command; may overlap |
| 3 | backlinks 01M8R7V5RBJM2XE1A8522K12HX | 174 | command; may overlap |
| 2 | chat --set | 173 | command; may overlap |
| 2 | chat --set | 173 | command; may overlap |
| 2 | opened 01M8S5H025VZMN3B08G12VSS76 | 171 | command; may overlap |
| 2 | chat --set | 170 | command; may overlap |
| 2 | today | 169 | command; may overlap |
| 3 | opened 01M8S5H025VZMN3B08G12VSS76 | 169 | command; may overlap |
| 2 | opened 01M8R7V5RBJM2XE1A8522K12HX | 168 | command; may overlap |
| 3 | notes 01M8S5H025VZMN3B08G12VSS76 | 167 | command; may overlap |
| 2 | chat --set | 166 | command; may overlap |
| 2 | show 01M8R7V5RBJM2XE1A8522K12HX | 166 | command; may overlap |
| 2 | ls --archived | 165 | command; may overlap |
| 3 | due --start | 164 | command; may overlap |
| 3 | inbox --import | 163 | command; may overlap |
| 3 | ls | 162 | command; may overlap |
| 2 | ls --archived | 161 | command; may overlap |
| 2 | notes 01M8S5H025VZMN3B08G12VSS76 | 161 | command; may overlap |
| 2 | ls --archived | 160 | command; may overlap |
| 2 | card show | 156 | command; may overlap |
| 2 | ls | 156 | command; may overlap |
| 3 | card show | 156 | command; may overlap |
| 2 | feed | 155 | command; may overlap |
| 2 | ls --ids | 153 | command; may overlap |
| 3 | ls --ids | 153 | command; may overlap |
| 2 | ls --ids | 152 | command; may overlap |
| 2 | ls | 152 | command; may overlap |
| 2 | status 01M8S5H025VZMN3B08G12VSS76 | 152 | command; may overlap |
| 3 | card show | 152 | command; may overlap |
| 3 | today | 152 | command; may overlap |
| 3 | ls --ids | 152 | command; may overlap |
| 3 | search Recall before a script rehearsal | 152 | command; may overlap |
| 3 | today | 152 | command; may overlap |
| 3 | ls --ids | 152 | command; may overlap |
| 2 | card show | 151 | command; may overlap |
| 2 | ls | 151 | command; may overlap |
| 2 | show 01M8S5H025VZMN3B08G12VSS76 | 151 | command; may overlap |
| 3 | today | 151 | command; may overlap |
| 2 | card show | 150 | command; may overlap |
| 2 | ls | 150 | command; may overlap |
| 3 | settings | 150 | command; may overlap |
| 3 | card show | 148 | command; may overlap |
| 1 | ls | 147 | command; may overlap |
| 3 | today | 147 | command; may overlap |
| 2 | ls --ids | 146 | command; may overlap |
| 2 | ls --ids | 146 | command; may overlap |
| 2 | feed | 144 | command; may overlap |
| 2 | dig --ready | 142 | command; may overlap |
| 3 | ls --archived | 142 | command; may overlap |
| 1 | feed | 141 | command; may overlap |
| 3 | opened 01M8S5H025VZMN3B08G12VSS76 | 140 | command; may overlap |
| 2 | today | 139 | command; may overlap |
| 3 | show 01M8S5H025VZMN3B08G12VSS76 | 139 | command; may overlap |
| 2 | show 01M8S5H025VZMN3B08G12VSS76 | 137 | command; may overlap |
| 3 | show 01M8R7V5RBJM2XE1A8522K12HX | 136 | command; may overlap |
| 3 | show 01M8S5H025VZMN3B08G12VSS76 | 135 | command; may overlap |
| 3 | notes 01M8S5H025VZMN3B08G12VSS76 | 134 | command; may overlap |
| 3 | notes 01M8R7V5RBJM2XE1A8522K12HX | 132 | command; may overlap |
| 2 | today | 128 | command; may overlap |
| 2 | today | 128 | command; may overlap |
| 2 | today | 126 | command; may overlap |
| 2 | ls --archived | 126 | command; may overlap |
| 3 | today | 126 | command; may overlap |
| 2 | chat --set | 125 | command; may overlap |
| 1 | rating fails ENOSPC | 124 | action/observation; fixed observation pause may be included |
| 1 | feed | 123 | command; may overlap |
| 2 | today | 121 | command; may overlap |
| 2 | status 01M8S5H025VZMN3B08G12VSS76 | 119 | command; may overlap |
| 2 | ls --ids | 119 | command; may overlap |
| 2 | add --stdin | 116 | command; may overlap |
| 3 | grade 01M8S5SG7SVENHFK9G5XRPBJ59 | 114 | command; may overlap |
| 2 | card show | 113 | command; may overlap |
| 3 | due --start | 113 | command; may overlap |
| 2 | ls | 112 | command; may overlap |
| 2 | show 01M8S5H025VZMN3B08G12VSS76 | 112 | command; may overlap |
| 3 | today | 111 | command; may overlap |
| 1 | feed | 109 | command; may overlap |
| 2 | ls | 109 | command; may overlap |
| 2 | ls | 108 | command; may overlap |
| 3 | backlinks 01M8S5H025VZMN3B08G12VSS76 | 107 | command; may overlap |
| 1 | ls | 106 | command; may overlap |
| 2 | feed | 106 | command; may overlap |
| 3 | card set | 106 | command; may overlap |
| 3 | highlight 01M8R7V5RBJM2XE1A8522K12HX | 106 | command; may overlap |
| 2 | review 01M8R7V70N02DHJK1BK8VSRNBH | 104 | command; may overlap |
| 1 | ls | 103 | command; may overlap |
| 2 | today | 103 | command; may overlap |
| 3 | show 01M8S5H025VZMN3B08G12VSS76 | 103 | command; may overlap |
| 1 | ls | 100 | command; may overlap |
| 2 | ls --ids | 100 | command; may overlap |

Day 1 instrumentation was added late. The delayed grade completed before the 84,392 ms observation (and remained pending at 61,320 ms); that is a bound, not an exact latency. Phone article recovery was present by 11,895 ms, also an upper bound. The 107,261 ms tutor observation includes both the first delayed reply and a queued follow-up.
