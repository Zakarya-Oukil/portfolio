// Single source for the deck, the presenter window and SCRIPT.md (node make-script.js).
// Put your names here.
var NAMES = { A: 'Zakarya Oukil', B: 'Cherif Alilat' };

var SLIDES = [
  {
    title: 'The Great Escape', scene: 'title', who: 'A', cover: true,
    lead: 'How to lock a program up, from chroot to virtual machines',
    notes: 'Press once to start: the alarm sounds and the first cell shuts. Meet PIX. PIX is a program. Today we try to lock it up, and every time we will ask the same question: can it get out? Each cell is a real isolation technique.'
  },
  {
    title: 'A program left loose', scene: 'loose', who: 'A',
    points: [
      ['What can go wrong', 'By default a program runs with all the rights of the user who started it. It can read your files, use the network and eat every CPU core.'],
      ['Security', 'A bug or a malicious program should only damage its own cell.'],
      ['Portability', 'The program carries its environment, so it runs the same on another machine.'],
      ['Resource control', 'One program must not starve the others of CPU, memory or disk.']
    ],
    notes: 'Here PIX is free and touches everything. We isolate for three reasons: security, portability and resource control. Keep these three words in mind, every cell serves some of them better than others.'
  },
  {
    title: 'What makes a cell strong', scene: 'title', who: 'A', dim: true, ladder: true, reveal: true,
    notes: 'The key idea of the whole talk: isolation level means how much the prisoner still shares with the host. The less it shares, the stronger the wall, and usually the more it costs. We climb this ladder from the top to the bottom.'
  },
  {
    title: 'Cell 1: chroot', scene: 'chroot', who: 'A', card: true, once: true,
    points: [
      ['How it works', 'The program sees one folder as the root of the file system, so it cannot name files outside it.'],
      ['Isolation level', 'File paths only. Same kernel, same processes, same network, same users.'],
      ['Strengths and limits', 'Free and simple. It was never a security boundary: a process with root rights can walk out.'],
      ['Used for', 'Repairing a Linux system, building packages, old server setups.']
    ],
    way: 'A rope marks the line. PIX just walks out of the open side.',
    notes: 'chroot dates from Unix at the end of the 1970s. It only changes what "/" means. Watch PIX: it walks out past the ropes. If the program is root, chroot does not hold it. Say clearly that it is not a security tool.'
  },
  {
    title: 'Cell 2: the sandbox', scene: 'sandbox', who: 'A', card: true,
    points: [
      ['How it works', 'The kernel filters what the program may ask for. seccomp blocks system calls; AppArmor and SELinux limit files and network.'],
      ['Isolation level', 'One process. It shares the kernel, but only through a narrow opening.'],
      ['Strengths and limits', 'Very light and fast. Writing a correct policy is hard, and a kernel or filter bug opens a hole.'],
      ['Used for', 'Browser tabs in Chrome and Firefox, phone apps on Android and iOS.']
    ],
    way: 'Every request goes through the filter. Red ones are refused.',
    notes: 'A sandbox does not give the program a separate world. It keeps it in the same world and checks every request. A system call is how a program asks the kernel for something: open a file, send data. The sandbox is the guard on that door.'
  },
  {
    title: 'Cell 3: the container', scene: 'container', who: 'A', card: true,
    points: [
      ['How it works', 'Linux namespaces hide the rest of the system and cgroups cap CPU and memory. An image packs the program with its libraries.'],
      ['Isolation level', 'A group of processes. The host kernel is shared by every container.'],
      ['Strengths and limits', 'Starts in under a second, little overhead, easy with Docker. A kernel bug or a privileged container can open the door.'],
      ['Used for', 'Microservices, CI pipelines, identical development environments.']
    ],
    way: 'PIX jumps on the floor. That floor is the one kernel everybody shares.',
    notes: 'Namespaces decide what the program can see. Cgroups decide how much it can use. The yellow slab is the shared host kernel. A container is not a small virtual machine: there is no second kernel inside. Docker on Windows or macOS uses a Linux virtual machine underneath for this reason.'
  },
  {
    title: 'Cell 4: the microVM', scene: 'microvm', who: 'B', card: true,
    points: [
      ['How it works', 'A very small virtual machine with its own kernel and almost no virtual devices. Firecracker and Kata Containers work this way.'],
      ['Isolation level', 'Separate kernel, hardware virtualisation. gVisor is a cousin: it answers system calls with its own kernel in user space.'],
      ['Strengths and limits', 'Much stronger than a container and boots in a fraction of a second. Needs virtualisation support and more setup.'],
      ['Used for', 'Serverless functions such as AWS Lambda, running customers\' untrusted code.']
    ],
    notes: 'This is the middle road: the speed of containers with the wall of a virtual machine. Fewer virtual devices means less code an attacker can target.'
  },
  {
    title: 'Cell 5: the virtual machine', scene: 'vm', who: 'B', card: true,
    points: [
      ['How it works', 'A hypervisor presents virtual hardware and each machine runs a full operating system. Type 1 runs on the hardware (ESXi, Hyper-V, Xen), type 2 runs on an OS (VirtualBox, VMware Workstation).'],
      ['Isolation level', 'Whole machine. Only the hardware and the hypervisor are shared, helped by Intel VT-x and AMD-V.'],
      ['Strengths and limits', 'Strong wall, any operating system, snapshots. Heavy: gigabytes of memory and disk, slow to boot.'],
      ['Used for', 'Cloud servers, testing other systems, analysing malware.']
    ],
    way: 'PIX bounces off the glass.',
    notes: 'The guest believes it has a real computer. The hypervisor is the only thing between guests, and it is much smaller than a full kernel, which is why the wall is strong. Strong does not mean perfect, as the next slide shows.'
  },
  {
    title: 'Special cells', scene: 'special', who: 'B', card: true,
    points: [
      ['WebAssembly', 'Code runs in a memory-safe box and can only call what the host hands to it. Very light and portable. Used in browsers, edge computing and plugins.'],
      ['Trusted enclaves', 'Intel SGX keeps a region of memory encrypted, even from the operating system. AMD SEV does it for whole virtual machines.'],
      ['The twist', 'An enclave protects the program from the host, the opposite direction of every other cell.'],
      ['Limits', 'WebAssembly only reaches what you give it access to. Enclaves depend on the processor vendor and have had side-channel attacks.']
    ],
    notes: 'Two unusual cells. WebAssembly is a sandbox built into the code format. Enclaves protect secrets from the machine owner, useful for cloud computing on sensitive data.'
  },
  {
    title: 'Real escapes', scene: 'title', who: 'B', reveal: true,
    points: [
      ['Container, 2019: CVE-2019-5736', 'A flaw in runc, used by Docker, let a process with root rights in a container overwrite the host runc program and become root on the host.'],
      ['Virtual machine, 2015: CVE-2015-3456 (VENOM)', 'A bug in the virtual floppy drive of QEMU could let a guest run code on the host, even with no floppy configured.'],
      ['Sandbox, 2025: CVE-2025-2783', 'A flaw in Chrome on Windows let a malicious page chain escape the browser sandbox. It was used in real attacks before the patch.']
    ],
    way: 'No cell is perfect. That is why we patch and add layers.',
    notes: 'These are real. VENOM is a good answer if the teacher asks whether VMs are fully safe: the bug was in emulated hardware. No public attack using VENOM was known when it was disclosed.'
  },
  {
    title: 'How the cells compare', scene: 'title', who: 'B', dim: true, table: true,
    notes: 'These scores are our own summary, not a measurement. They depend on configuration: a badly configured virtual machine can be weaker than a well configured sandbox.'
  },
  {
    title: 'Which cell for which job?', scene: 'layers', who: 'A', reveal: true,
    points: [
      ['Opening an unknown website', 'A sandbox. The browser already does it.'],
      ['Shipping your own web service', 'A container.'],
      ['Running a stranger\'s code on your servers', 'A microVM.'],
      ['Running another operating system or studying malware', 'A virtual machine.'],
      ['Best answer in practice', 'Layers: a sandboxed program, in a container, in a virtual machine.']
    ],
    way: 'Which cell would you choose?',
    notes: 'Ask the class before each answer: which cell would you choose? Then click to reveal it. Finish with the two of you. There is no best technique, only the right one for the threat, the cost and the people who must run it. Thank the class and open the questions.'
  }
];

var LADDER = [
  ['chroot', 'Shares almost everything: kernel, processes, network', 100],
  ['Sandbox', 'Shares the kernel through a filter', 82],
  ['Container', 'Shares the kernel', 66],
  ['MicroVM', 'Shares only hardware and a small hypervisor', 40],
  ['Virtual machine', 'Shares only hardware and the hypervisor', 30]
];

var TABLE = [
  ['Cell', 'Isolation', 'Speed cost', 'Ease of use'],
  ['chroot', 1, 'Very low', 'Easy'],
  ['Sandbox', 3, 'Very low', 'Policies are hard'],
  ['Container', 3, 'Low', 'Easy'],
  ['MicroVM', 4, 'Moderate', 'Needs setup'],
  ['Virtual machine', 5, 'Highest', 'Easy but heavy']
];

if (typeof module !== 'undefined') module.exports = { NAMES: NAMES, SLIDES: SLIDES };
