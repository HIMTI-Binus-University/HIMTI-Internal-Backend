// Stable keys are independent of the run date. Course codes match the BINUS syllabus.
export const courses = {
   calculus: 'MATH6021001',
   algebra: 'MATH6030001',
   structures: 'COMP6056001',
   databases: 'COMP6079001',
};
export const campuses = {
   'alam-sutera': 'Alam Sutera',
   kemanggisan: 'Kemanggisan',
   bandung: 'Bandung',
   bekasi: 'Bekasi',
};
export const prefix = 'komsat-demo-v1-';
export const tutors = ['Mira Example', 'Theo Sample', 'June Testwell'];

export const notes = [
   {
      key: 'slope',
      course: 'calculus',
      title: 'Estimating a derivative from measurements',
      academicPeriod: '2026/2027',
      examType: 'Mid Exam',
      content: `## From average speed to instantaneous speed

A cart travels $s(t)=t^2$ metres in the first few seconds. To estimate its speed at two seconds, divide the change in position by the length of the observation window.

| Window (seconds) | Distance (metres) | Average speed (m/s) |
| --- | --- | --- |
| 2 to 3 | 5 | 5 |
| 2 to 2.1 | 0.41 | 4.1 |
| 2 to 2.01 | 0.0401 | 4.01 |

### Check the limit

Expanding the numerator gives $((2+h)^2-4)/h=4+h$ for nonzero $h$. The limit is **4 m/s**. Why would substituting zero before cancellation fail?

\`\`\`python
for h in (1, 0.1, 0.01):
    print(((2 + h)**2 - 4) / h)
\`\`\`

Compare with the [definition of the derivative](https://openstax.org/books/calculus-volume-1/pages/3-1-defining-the-derivative).`,
   },
   {
      key: 'join',
      course: 'databases',
      title: 'Counting empty groups with a left join',
      academicPeriod: '2025/2026',
      examType: 'Final Exam',
      content: `## Keep every study room in the report

Room A has two bookings. Room B has none. A left join preserves B by supplying a row with null booking fields. Count a non-null booking key to avoid counting that placeholder.

\`\`\`sql
SELECT r.id, COUNT(b.id) AS bookings
FROM rooms AS r
LEFT JOIN bookings AS b ON b.room_id = r.id
GROUP BY r.id;
\`\`\`

| Room | COUNT(*) | COUNT(b.id) |
| --- | --- | --- |
| A | 2 | 2 |
| B | 1 | 0 |

### Practice

Count only confirmed bookings. Add the status condition to **ON**. A WHERE condition on the booking status would discard the null row and remove B. See [PostgreSQL table expressions](https://www.postgresql.org/docs/current/queries-table-expressions.html).`,
   },
   {
      key: 'queue',
      course: 'structures',
      title: 'Tracing breadth-first search',
      academicPeriod: '2026/2027',
      examType: 'Final Exam',
      content: `## Find the fewest edges

From A, visit B and C. Both lead to D. Mark vertices when adding them to the queue so that D enters only once. Each new layer adds one edge to the shortest path in an unweighted graph.

\`\`\`python
from collections import deque
graph = {'A': ['B', 'C'], 'B': ['D'], 'C': ['D'], 'D': []}
queue = deque(['A'])
distance = {'A': 0}
while queue:
    v = queue.popleft()
    for w in graph[v]:
        if w not in distance:
            distance[w] = distance[v] + 1
            queue.append(w)
\`\`\`

### Trace the queue

After A leaves, the queue holds B and C. After B leaves, it holds C and D. The distance to D is two. With adjacency lists the traversal takes $O(V+E)$ time. Try adding an edge from A to D and predict the new distance.

[Python deque operations](https://docs.python.org/3/library/collections.html#collections.deque)`,
   },
   {
      key: 'area',
      course: 'algebra',
      title: 'Area and orientation under a linear map',
      academicPeriod: '2025/2026',
      examType: 'Mid Exam',
      content: `## What happens to a unit square?

Scaling the horizontal axis by three and reflecting the vertical axis gives a rectangle of area three. Its determinant is $3(-1)=-3$. The sign captures the reversal of orientation.

### Practice

Map the basis vectors to (2, 1) and (4, 2). Both images lie on one line, so the square collapses and its area becomes zero. Check this with $ad-bc$.`,
   },
   {
      key: 'integral',
      course: 'calculus',
      title: 'Signed area and total distance',
      academicPeriod: '2026/2027',
      examType: 'Final Exam',
      draft: true,
      content: `## Split the interval at a change of direction

For $v(t)=t-2$ on the interval from zero to four seconds, the two triangular areas cancel. Displacement is zero, but each triangle contributes two metres to the distance. Integrate the absolute speed to recover all four metres.`,
   },
] as const;

type Slot = [
   key: string,
   course: keyof typeof courses,
   title: string,
   type: 'Study Club' | 'Responsi',
   campus: keyof typeof campuses | null,
   dayOffset: number,
   hour: number,
];
// Nonnegative offsets are relative to the five-session date; negative ones to today.
export const slots: Slot[] = [
   [
      'vectors',
      'algebra',
      'Vector addition lab',
      'Study Club',
      'bandung',
      -6,
      10,
   ],
   ['rates', 'calculus', 'Rates of change', 'Responsi', null, -2, 15],
   ['limits', 'calculus', 'Limits from graphs', 'Study Club', null, 0, 9],
   ['queries', 'databases', 'Join practice', 'Responsi', 'kemanggisan', 0, 11],
   [
      'trees',
      'structures',
      'Tree traversal lab',
      'Study Club',
      'alam-sutera',
      0,
      14,
   ],
   [
      'matrix',
      'algebra',
      'Matrix transformations',
      'Responsi',
      'bandung',
      0,
      16,
   ],
   ['stacks', 'structures', 'Stack puzzles', 'Study Club', 'bekasi', 0, 19],
   ['indexes', 'databases', 'Choosing an index', 'Study Club', null, 1, 10],
   ['areas', 'calculus', 'Integration practice', 'Responsi', 'bekasi', 1, 14],
   ['basis', 'algebra', 'Changing basis', 'Study Club', 'bandung', 2, 9],
   ['queues', 'structures', 'Queue simulation', 'Responsi', null, 3, 13],
   ['keys', 'databases', 'Candidate keys', 'Responsi', 'alam-sutera', 4, 16],
   [
      'rehearsal',
      'calculus',
      'Private tutor rehearsal',
      'Study Club',
      null,
      5,
      10,
   ],
];

export const videos = [
   { course: 'databases', title: 'SQL for beginners', id: 'HXV3zeQKqGY' },
   {
      course: 'structures',
      title: 'Algorithms and data structures',
      id: '8hly31xKli0',
   },
   { course: 'calculus', title: 'The essence of calculus', id: 'WUvTyaaNkzM' },
   { session: 'vectors', title: 'Vectors', id: 'fNk_zzaMoSs' },
   {
      session: 'rates',
      title: 'The paradox of the derivative',
      id: '9vKqVkMQHKk',
   },
   {
      course: 'algebra',
      title: 'Linear transformations',
      id: 'kYB8IZa5AuE',
      draft: true,
   },
] as const;
