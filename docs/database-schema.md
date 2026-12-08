# Schemas beside database coding questions

The Schema section appears before the answer editor in checkpoint SQL/relational-algebra tasks, all 36 exam SQL questions, seven targeted SQL drills, and their wrong-answer retries. It contains field names and types, primary keys, complete foreign-key column groups, and reference CREATE TABLE statements. JSON tasks additionally show the paths and JSON value types used by the question.

The course university schema follows the user's ten-table, 39-column specification. Section references classroom using the pair `(building, room_number)`. Teaches and takes reference section using all four section-key columns. A PK badge on several columns denotes one composite key, not separate uniqueness constraints.

The mock university schema uses person/course/attempt/prereq, including `course.cid`; it must not be confused with the course handouts' `course.course_id`. Exam metadata is parsed directly from the DDL already used by the SQL grader, preserving the hospital and bike-share variants too. The question's additional assumptions remain visible separately.

The handout's JSON examples and abbreviated targeted-drill relations do not specify every SQL type or constraint. Supplementary exercise types are explicitly labeled, and unspecified primary/foreign keys are not invented. The instructor document ID type is explicitly described as a webpage practice convention; course_doc retains an unspecified primary key. No new foreign key is assumed between a document table and the relational university tables.

`tools/test-database-schema.mjs` covers every checkpoint coding question, all exam SQL questions, all seven drills, field types, distinct course variants, and executable composite foreign-key rejection cases. Existing grading, answers and browser storage keys are unchanged.
