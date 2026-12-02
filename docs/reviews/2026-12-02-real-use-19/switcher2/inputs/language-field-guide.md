# Language workshop field guide

## Plan a small comparison

When teaching language choices, compare the same concrete task in each language. Write down who owns memory, who releases it, and how failures are reported. A familiar name does not imply the same behavior. C and C++ share many spellings, but their resource-management tools differ.

| Language | Resource tool | Typical use |
| --- | --- | --- |
| C | Explicit cleanup | Small embedded programs |
| C++ | RAII | Resource-owning objects |
| Rust | Ownership checking | Memory-safe systems |

## C in practice

In C, a successful allocation must have a corresponding release on every path that owns the allocation. Error returns make it especially important to trace cleanup. A small function with a single cleanup exit can make that reasoning easier to inspect. Explicit cleanup is a technique, not a guarantee that every program is correct.

## C++ in practice

In C++, resource acquisition is initialization, usually called RAII, ties a resource to an object's lifetime. A destructor releases what the object owns when its lifetime ends. This reduces the number of separate cleanup paths that the programmer must maintain. Ownership still needs a clear design.

## Teach with retrieval

Ask a learner to compare the two resource tools before showing the table again. Have them sketch a resource lifetime, then mark its release point. Check the comparison against a short example. A useful note explains when to choose a tool rather than merely repeating its name.
