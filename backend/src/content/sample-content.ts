export const SAMPLE_TITLE = 'DSA Foundations: Arrays to Dynamic Programming';
export const SAMPLE_MARKDOWN = `# Arrays
Arrays are contiguous blocks of memory that store elements of the same type and give O(1) access by index. Almost every other data structure and algorithm in this guide is expressed in terms of arrays, so indexing, iteration, and in-place swaps must feel automatic before moving on.

# Two Pointers
Two Pointers is a traversal pattern where two indices move through an array under a rule, such as converging from both ends or advancing at different speeds. It converts many O(n^2) scans over arrays into O(n) passes and is the first pattern worth mastering after basic iteration.

# Hash Maps
Hash Maps trade memory for speed by mapping keys to buckets through a hash function, giving average O(1) lookups. They pair naturally with array traversal to remember what has already been seen, which is the core trick behind problems like two-sum and de-duplication.

# Recursion
Recursion solves a problem by reducing it to smaller instances of itself until a base case is reached. Understanding the call stack, base cases, and how state flows through recursive calls is a hard prerequisite for trees, backtracking, and dynamic programming.

# Binary Search
Binary Search repeatedly halves a sorted search space, achieving O(log n) lookups. Beyond sorted arrays, the same idea searches over answer spaces, and writing a bug-free implementation requires solid comfort with array indices and loop invariants.

# Trees
Trees are hierarchical structures of nodes with parent-child relationships, most commonly binary trees. Every standard tree traversal is a small recursive program, so recursion fluency directly determines how quickly tree problems fall.

# Backtracking
Backtracking explores a decision tree by choosing, recursing, and undoing choices, pruning branches that cannot lead to valid answers. It generalizes recursion into systematic search and is the standard approach for permutations, combinations, and constraint problems.

# Dynamic Programming
Dynamic Programming removes redundant work from recursive solutions by storing subproblem results, either top-down with memoization or bottom-up with tables. It presumes fluency in recursion and arrays, and it is the single most heavily tested advanced topic in interviews.

# Graphs
Graphs model entities and relationships as vertices and edges, generalizing trees to arbitrary connections. Breadth-first and depth-first traversals reuse recursion, queues, and hash maps, which is why graphs sit late in the prerequisite chain.

# System Design Basics
System Design Basics apply data-structure trade-offs at scale: hash-based sharding, tree-based indexes, and graph-shaped service dependencies. A working command of the earlier topics is what makes capacity and latency reasoning concrete rather than hand-wavy.
`;
