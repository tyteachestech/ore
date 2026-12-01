# Longhaul study note: concurrency

Concurrent work can overlap while tasks wait for input or output. Shared mutable state creates ordering problems when two operations read an old value and both write a replacement. Serializing dependent writes or using a transaction can preserve the intended order. Independent reads may safely run together; two edits of the same note need a defined conflict policy.
