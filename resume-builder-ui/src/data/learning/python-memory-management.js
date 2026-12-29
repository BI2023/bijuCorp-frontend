export default {
  id: "python-memory-management",
  order: 1,
  title: "Memory Management in Python",
  shortTitle: "Python Memory Management",
  badge: "Python",
  emoji: "🐍",
  category: "Python",
  pillar: "Concepts",
  difficulty: "Core to Advanced",
  readTime: "10 min read",
  updatedAt: "2026",
  summary:
    "Understand how Python manages memory under the hood — from the call stack and private heap to reference counting, generational garbage collection, pymalloc arenas, interning, and avoiding memory leaks.",
  tags: [
    "Python",
    "Memory Management",
    "Stack vs Heap",
    "Garbage Collection",
    "CPython Internals",
    "Interview Prep",
  ],
  highlights: [
    "Stack frames hold local names & references; Heap stores all actual objects",
    "Reference counting frees unreferenced objects immediately; Cyclic GC cleans reference cycles",
    "pymalloc pools & arenas reduce OS allocation overhead for objects <= 512 bytes",
    "Includes interactive Stack vs Heap visualizer + 7 Interview Q&As",
  ],
  introCallout: {
    title: "How Python Sees Memory",
    text: "Python's memory model is fully managed by the interpreter — so developers don't deal directly with stack vs heap allocations like in C or C++, yet the exact same ideas still apply under the hood.",
  },
  sections: [
    {
      id: "stack-and-heap",
      title: "Stack vs Heap in Python",
      subtitle: "Where variable names live vs where actual objects live",
      lead: "Every time your Python code runs, two logical memory regions work together: the Call Stack tracks active function executions and local variable names, while the Private Heap holds every Python object you create.",
      dualCards: [
        {
          id: "stack",
          title: "Stack in Python",
          badge: "Call Stack • LIFO",
          accent: "cyan",
          points: [
            "Python uses a call stack to track function calls and their local scopes.",
            "Function frames, local names, and object references live here.",
            "Automatically allocated when a function is called and freed immediately when the function returns.",
            "Each thread gets its own isolated call stack (bounded by sys.getrecursionlimit()).",
          ],
        },
        {
          id: "heap",
          title: "Heap in Python",
          badge: "Private Heap • Dynamic",
          accent: "teal",
          points: [
            "All actual data (objects — ints, strings, lists, dicts, functions, class instances) live on the heap.",
            "Variables (names) in functions are references (pointers) to these heap objects.",
            "Python uses reference counting + generational garbage collection to manage heap memory.",
            "Shared across all threads in the Python process and managed by the interpreter's private allocator.",
          ],
        },
      ],
      codeExample: {
        title: "Stack References Pointing to Heap Objects",
        language: "python",
        code: `def foo():
    x = 10         # 'x' is a name on the stack -> points to int(10) on the heap
    y = [1, 2, 3]  # list object is on the heap, 'y' is a reference to it

foo()              # When foo() finishes, its stack frame is popped automatically`,
        caption:
          "Names live in the function's stack frame; the actual int and list objects live on Python's private heap.",
      },
      mappingBox: {
        title: "So in Python:",
        items: [
          {
            left: "Names (variable references)",
            right: "Stored in the Stack Frame",
            accent: "cyan",
          },
          {
            left: "Actual objects (ints, lists, dicts, etc.)",
            right: "Stored on the Private Heap",
            accent: "teal",
          },
        ],
      },
      interactiveVisualizer: "python-stack-heap",
      summaryVerdicts: [
        {
          type: "yes",
          title: "Garbage collector cleans the heap",
          description:
            "Reclaims memory from heap objects that are no longer reachable (via reference counting and cyclic GC).",
        },
        {
          type: "no",
          title: "Garbage collector does not clean the stack",
          description:
            "Stack memory is freed automatically in LIFO order the moment functions/methods finish executing.",
        },
      ],
      comparisonTable: {
        caption: "Stack vs Heap Memory in CPython at a Glance",
        headers: ["Dimension", "Call Stack", "Private Heap"],
        rows: [
          [
            "What is stored",
            "Function frames, execution state, local variable names (references)",
            "All actual Python objects (int, str, list, dict, class instances, functions)",
          ],
          [
            "Who manages cleanup",
            "Automatic (frame popped when function returns)",
            "CPython Memory Manager (Reference Counting + Cyclic GC)",
          ],
          [
            "Access & Allocation speed",
            "Very fast (pointer push/pop in LIFO order)",
            "Slightly slower (dynamic allocation via pymalloc / OS allocator)",
          ],
          [
            "Size & Overflow",
            "Fixed recursion depth (default 1000 frames -> RecursionError)",
            "Grows dynamically up to available system RAM (MemoryError)",
          ],
          [
            "Thread visibility",
            "Private to each thread",
            "Shared across all threads in the interpreter",
          ],
        ],
      },
    },
    {
      id: "pyobject-internals",
      title: "Everything Is an Object (PyObject)",
      subtitle: "Why even a small integer takes 28 bytes on the heap",
      lead: "Unlike C or Java primitives, Python has no unboxed primitive values. Every value on the heap is a full C struct (PyObject) carrying metadata alongside its data.",
      bullets: [
        {
          label: "ob_refcnt (Reference Count)",
          text: "An integer tracking how many variable names, container slots, or frames currently reference this object.",
        },
        {
          label: "ob_type (Type Pointer)",
          text: "A pointer to the object's type object (e.g., int, list, dict), which defines its methods, operators, and behavior.",
        },
        {
          label: "Payload (Actual Value)",
          text: "The stored data itself — e.g., variable-precision digits for int, character buffer for str, or array of pointers for list.",
        },
        {
          label: "Object Identity via id()",
          text: "In CPython, id(obj) returns the object's actual memory address on the heap, while sys.getsizeof(obj) returns its shallow size in bytes.",
        },
      ],
      codeExample: {
        title: "Inspecting Heap Identity & Object Size",
        language: "python",
        code: `import sys

x = 10
y = [1, 2, 3]

print(id(x))             # Memory address of int(10) on the heap
print(sys.getsizeof(x))  # 28 bytes (PyObject header + arbitrary-precision int payload)
print(sys.getsizeof(y))  # 88 bytes (list header + over-allocated pointer array; excludes elements!)`,
        caption:
          "Note: sys.getsizeof() on a list measures only the list container itself (its header + pointer slots), not the sizes of the objects it points to.",
      },
    },
    {
      id: "reference-counting",
      title: "Reference Counting (Primary Mechanism)",
      subtitle: "Instant, deterministic memory reclamation",
      lead: "CPython's first line of memory management is reference counting. Every heap object maintains a counter of active references; the instant that counter reaches zero, the object is deallocated immediately.",
      dualCards: [
        {
          id: "inc-ref",
          title: "What Increments Ref Count (+1)",
          badge: "Py_INCREF",
          accent: "teal",
          points: [
            "Assigning an object to a new variable (b = a).",
            "Passing an object as an argument to a function.",
            "Storing an object inside a container (list.append(a), dict['k'] = a).",
            "Assigning an object as an attribute on an instance (self.data = a).",
          ],
        },
        {
          id: "dec-ref",
          title: "What Decrements Ref Count (-1)",
          badge: "Py_DECREF",
          accent: "amber",
          points: [
            "A local variable goes out of scope when its function finishes.",
            "Deleting a reference explicitly with del x.",
            "Reassigning a variable to another object (x = 99).",
            "Removing an object from a container or destroying the container itself.",
          ],
        },
      ],
      codeExample: {
        title: "Watching Reference Counts in Action",
        language: "python",
        code: `import sys

a = [10, 20, 30]
print(sys.getrefcount(a))  # 2 -> 'a' + temporary argument passed to getrefcount()

b = a                      # Aliasing: points to the SAME heap list
print(sys.getrefcount(a))  # 3

del b                      # Unbinds name 'b' from stack; heap list still alive!
print(sys.getrefcount(a))  # 2

a = None                   # Refcount drops to 0 -> list is freed immediately`,
        caption:
          "Key takeaway: del x does NOT directly delete the object — it removes the name 'x' from the namespace and decrements the object's reference count by 1.",
      },
      callout: {
        tone: "warning",
        title: "The Blind Spot of Reference Counting: Reference Cycles",
        text: "If object A references object B and object B references object A (or a list appends itself: lst.append(lst)), their reference counts stay >= 1 even after all stack variables disappear. Reference counting alone can never free them — which is why Python also ships a cyclic Garbage Collector.",
      },
    },
    {
      id: "garbage-collection",
      title: "Generational Garbage Collector (gc)",
      subtitle: "How Python breaks reference cycles without slowing down your app",
      lead: "To solve reference cycles, CPython runs a cyclic, generational garbage collector alongside reference counting. It tracks only container objects (lists, dicts, sets, tuples, custom class instances) because simple immutable types like int or str can never form a reference cycle.",
      bullets: [
        {
          label: "Weak Generational Hypothesis",
          text: "Most objects become unreachable shortly after creation, while objects that survive several collections tend to live for a long time.",
        },
        {
          label: "Generation 0 (Youngest)",
          text: "All newly created container objects start here. Collected most frequently — by default whenever net allocations minus deallocations exceed 700.",
        },
        {
          label: "Generation 1 (Middle)",
          text: "Objects that survive a Gen 0 sweep are promoted here. Collected after 10 Gen 0 collections.",
        },
        {
          label: "Generation 2 (Oldest)",
          text: "Long-lived objects promoted from Gen 1. Collected least frequently (after 10 Gen 1 collections), keeping GC pauses minimal.",
        },
      ],
      codeExample: {
        title: "Creating & Collecting a Reference Cycle with gc",
        language: "python",
        code: `import gc

class Node:
    def __init__(self, name):
        self.name = name
        self.partner = None

# Default generational thresholds: (700, 10, 10)
print("Thresholds:", gc.get_threshold())

a = Node("A")
b = Node("B")
a.partner = b
b.partner = a  # Reference cycle!

del a, b       # Stack refs gone, but both Nodes still have refcount == 1

unreachable = gc.collect()  # Cyclic GC detects the isolated island and frees it
print(f"Collected {unreachable} unreachable objects")`,
        caption:
          "Use weakref.ref() when building caches, observer registries, or parent-child links so objects don't keep each other alive in cycles.",
      },
    },
    {
      id: "pymalloc-allocator",
      title: "Private Heap & pymalloc Architecture",
      subtitle: "Why Python rarely calls OS malloc() directly for small objects",
      lead: "Calling the operating system's malloc() and free() for every tiny integer or short string would be painfully slow and cause memory fragmentation. CPython solves this with a specialized 3-tier allocator called pymalloc for all objects up to 512 bytes.",
      tiers: [
        {
          name: "Arenas",
          size: "256 KB",
          description:
            "Largest memory chunks requested directly from the OS (via mmap/VirtualAlloc). Each arena holds up to 64 pools.",
        },
        {
          name: "Pools",
          size: "4 KB",
          description:
            "Page-sized slices inside an arena. Every pool only allocates blocks of a single size class (e.g., all 32-byte blocks), preventing internal fragmentation.",
        },
        {
          name: "Blocks",
          size: "8 – 512 B",
          description:
            "Fixed-size slots in 8-byte increments (8, 16, 24, ..., 512 bytes) where individual small Python objects actually sit.",
        },
      ],
      bullets: [
        {
          label: "Objects Larger Than 512 Bytes",
          text: "Large buffers (big lists, strings, bytearrays) bypass pymalloc and delegate directly to the standard C allocator.",
        },
        {
          label: "Why Memory Doesn't Immediately Return to the OS",
          text: "When you delete millions of small objects, pymalloc returns those blocks to free lists inside their pools for fast reuse. An arena is only returned to the OS when every single pool inside that 256 KB arena is completely empty — explaining why process RSS often stays high after a spike.",
        },
      ],
    },
    {
      id: "interning-and-caching",
      title: "Object Caching, Interning & is vs ==",
      subtitle: "How CPython avoids allocating duplicate objects on the heap",
      lead: "Because Python objects live on the heap, allocating brand-new objects for frequently used values would waste RAM and CPU cycles. CPython optimizes common values through pre-allocation and interning.",
      bullets: [
        {
          label: "Small Integer Cache (-5 to 256)",
          text: "CPython pre-allocates integers from -5 through 256 at startup. Any expression producing an int in this range reuses the exact same heap object.",
        },
        {
          label: "String Interning",
          text: "Identifier-like strings (alphanumeric + underscores) and compile-time constants are often interned so identical strings share one memory address. You can force interning with sys.intern(s) to save memory when storing millions of repeated keys.",
        },
        {
          label: "Identity (is) vs Equality (==)",
          text: "'is' checks whether two stack names point to the exact same heap address (id(a) == id(b)); '==' checks whether their values are equal. Never rely on 'is' to compare numbers or strings — reserve 'is' for singletons like None, True, and False.",
        },
      ],
      codeExample: {
        title: "Small Int Caching & String Interning Pitfall",
        language: "python",
        code: `import sys

# Small ints (-5 to 256) share the same heap object
a = 256
b = 256
print(a is b)  # True (same cached heap object)

# Dynamically created ints outside [-5, 256] are distinct objects
c = int("257")
d = int("257")
print(c == d)  # True  (same value)
print(c is d)  # False (different heap objects!)

# Explicit string interning for memory-heavy duplicate strings
s1 = sys.intern("user_session_active_flag")
s2 = sys.intern("".join(["user_session_", "active_flag"]))
print(s1 is s2)  # True (single shared heap object)`,
        caption:
          "Always compare values with '==' and singletons with 'is None'. Relying on 'is' for ints or strings depends on interpreter implementation details.",
      },
    },
    {
      id: "mutability-and-aliasing",
      title: "Mutability, Aliasing & Function Arguments",
      subtitle: "Call by Object Reference (Call by Sharing)",
      lead: "Understanding that variables are stack references to heap objects immediately clarifies Python's mutability behavior and function argument passing.",
      bullets: [
        {
          label: "Immutable Objects (int, float, str, tuple, frozenset)",
          text: "Cannot be changed in place. Doing x += 1 creates a new int object on the heap and rebinds the stack name 'x' to the new address.",
        },
        {
          label: "Mutable Objects (list, dict, set, custom instances)",
          text: "Can be modified in place at the same heap address. Every stack reference pointing to that object sees the change immediately (aliasing).",
        },
        {
          label: "Shallow Copy vs Deep Copy",
          text: "copy.copy() (or list[:]) creates a new outer container holding references to the SAME nested objects. copy.deepcopy() recursively duplicates nested mutable objects onto new heap addresses.",
        },
        {
          label: "Classic Trap: Mutable Default Arguments",
          text: "Default parameter values are evaluated ONCE when 'def' executes and live on the function object in the heap — so def add(x, bag=[]) shares the exact same list across every call!",
        },
      ],
      codeExample: {
        title: "Aliasing & Fixing the Mutable Default Argument Bug",
        language: "python",
        code: `# Pitfall: default list is created ONCE on the heap when the function is defined
def bad_append(item, bucket=[]):
    bucket.append(item)
    return bucket

print(bad_append(1))  # [1]
print(bad_append(2))  # [1, 2]  <-- unexpected shared heap object!

# Fix: use None as sentinel and allocate a fresh list per call
def safe_append(item, bucket=None):
    if bucket is None:
        bucket = []
    bucket.append(item)
    return bucket`,
        caption:
          "Default values live in func.__defaults__ on the heap for the lifetime of the function object.",
      },
    },
    {
      id: "optimization-and-leaks",
      title: "Memory Leaks, Optimization & Profiling Tools",
      subtitle: "Practical techniques for writing memory-efficient Python",
      lead: "Automatic garbage collection eliminates manual free() bugs, but Python programs can still leak memory whenever objects remain unintentionally reachable from global state, caches, closures, or lingering callbacks.",
      dualCards: [
        {
          id: "common-leaks",
          title: "Common Causes of Memory Leaks",
          badge: "Watch Out",
          accent: "rose",
          points: [
            "Unbounded module-level lists, dicts, or @lru_cache(maxsize=None) caches that grow forever.",
            "Closures or lambdas accidentally capturing large local dataframes/buffers in their enclosing scope.",
            "Event listeners, callbacks, or observer registries that never unsubscribe removed objects.",
            "Unclosed files, sockets, or database cursors holding native OS buffers outside Python's heap.",
          ],
        },
        {
          id: "best-practices",
          title: "High-Impact Optimization Tips",
          badge: "Best Practices",
          accent: "emerald",
          points: [
            "Use __slots__ on data-heavy classes to drop per-instance __dict__ (saves ~40-60% RAM).",
            "Prefer generators (yield / (x for x in ...)) over giant materialized lists for streaming data.",
            "Use weakref.WeakValueDictionary / weakref.ref for caches and back-references.",
            "Always wrap I/O resources in context managers (with open(...) as f:) and bound cache sizes.",
          ],
        },
      ],
      codeExample: {
        title: "Cutting Class Memory with __slots__ & Profiling with tracemalloc",
        language: "python",
        code: `import tracemalloc

class RegularPoint:
    def __init__(self, x, y):
        self.x = x   # Stored inside a per-instance __dict__ on the heap
        self.y = y

class SlottedPoint:
    __slots__ = ("x", "y")  # Fixed descriptor slots, no __dict__ allocated
    def __init__(self, x, y):
        self.x = x
        self.y = y

tracemalloc.start()
points = [SlottedPoint(i, i) for i in range(100_000)]
current, peak = tracemalloc.get_traced_memory()
print(f"Current: {current / 1e6:.2f} MB | Peak: {peak / 1e6:.2f} MB")
tracemalloc.stop()`,
        caption:
          "Built-in tracemalloc tracks exact line-by-line Python heap allocations with zero external dependencies. For production profiling, also look at memray and objgraph.",
      },
    },
  ],
  interviewQuestions: [
    {
      question: "Does Python's garbage collector clean both the stack and the heap?",
      answer:
        "No. The garbage collector (reference counting + cyclic GC) ONLY manages objects on the private heap. Stack memory (function call frames and local variable names) is freed automatically in LIFO order the moment each function finishes executing.",
    },
    {
      question: "Why does Python need a cyclic garbage collector if it already has reference counting?",
      answer:
        "Reference counting frees objects immediately when their count hits 0, but it cannot detect reference cycles (e.g., object A points to B and B points back to A). Even after all external references vanish, both objects still have refcount >= 1. The cyclic generational GC periodically traverses tracked container objects to find and reclaim unreachable reference islands.",
    },
    {
      question: "What does `del x` actually do in Python?",
      answer:
        "`del x` does NOT directly destroy the object or force garbage collection. It simply removes the name `x` from the current namespace (stack frame or dict) and decrements the heap object's reference count by 1. The object is only freed if its reference count drops to 0 (or later via cyclic GC).",
    },
    {
      question: "Is Python pass-by-value or pass-by-reference?",
      answer:
        "Neither in the traditional C++ sense — Python uses Call by Object Reference (also called Call by Sharing). Passing a variable copies the reference onto the callee's stack frame so both names point to the same heap object. Mutating a mutable object (like a list) is visible to the caller, while rebinding the parameter name inside the function does not affect the caller's reference.",
    },
    {
      question: "Why is `a is b` True for 256, but often False for 257?",
      answer:
        "CPython pre-allocates and caches small integers from -5 to 256 at startup so all references to 256 point to the same singleton heap object (`id(a) == id(b)`). Values outside that range allocated at runtime live at separate heap addresses, so `is` returns False even though `==` returns True.",
    },
    {
      question: "How does `__slots__` reduce memory consumption in Python classes?",
      answer:
        "By default, every Python class instance allocates a dynamic `__dict__` hash table on the heap to store its attributes. Defining `__slots__ = ('a', 'b')` replaces that per-instance dictionary with a compact fixed-size array of pointers on the instance struct, cutting per-object RAM usage by roughly 40-60% and speeding up attribute lookup.",
    },
    {
      question: "Why doesn't Python's process memory (RSS) always drop after deleting a huge list?",
      answer:
        "CPython's `pymalloc` allocator organizes small objects (<= 512 bytes) inside 4 KB pools grouped into 256 KB arenas. Deleting objects marks their blocks as free for reuse inside Python's private heap, but an arena is only returned to the OS when every pool inside it becomes completely empty. Fragmentation can therefore keep OS-reported RSS elevated.",
    },
  ],
  cheatSheet: [
    {
      label: "Stack vs Heap",
      value: "Names & call frames -> Stack (auto-freed on return). All actual objects -> Private Heap (managed by interpreter).",
    },
    {
      label: "Primary Cleanup",
      value: "Reference Counting (`ob_refcnt` -> 0 triggers immediate deallocation).",
    },
    {
      label: "Cycle Cleanup",
      value: "Generational GC (Gen 0 / Gen 1 / Gen 2, default thresholds 700 / 10 / 10) cleans unreachable container cycles.",
    },
    {
      label: "Small Allocator",
      value: "`pymalloc` manages objects <= 512 B using Blocks -> Pools (4 KB) -> Arenas (256 KB).",
    },
    {
      label: "Must-Know Tools",
      value: "`id()`, `sys.getsizeof()`, `sys.getrefcount()`, `gc`, `weakref`, `tracemalloc`, `__slots__`.",
    },
  ],
}
