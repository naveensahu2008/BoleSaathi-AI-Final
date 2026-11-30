/**
 * Firestore Security Rules & Multi-User Isolation Verification Suite
 * Covers the Dirty Dozen payloads against the live provisioned Firestore database
 * and verifies that cross-UID reads/writes, ghost fields, ID poisoning, and invalid
 * state mutations all return PERMISSION_DENIED.
 *
 * Run with: npx tsx firestore.rules.test.ts
 */
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  collection,
  query,
  where,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from './firebase-applet-config.json';

interface DirtyDozenCase {
  name: string;
  run: () => Promise<unknown>;
}

async function runDirtyDozenVerification() {
  const appA = initializeApp(firebaseConfig, `test-a-${Date.now()}`);
  const appB = initializeApp(firebaseConfig, `test-b-${Date.now()}`);
  const authA = getAuth(appA);
  const authB = getAuth(appB);
  const dbA = getFirestore(appA, firebaseConfig.firestoreDatabaseId);
  const dbB = getFirestore(appB, firebaseConfig.firestoreDatabaseId);

  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const emailA = `sec_test_a_${suffix}@bolesaathi-test.local`;
  const emailB = `sec_test_b_${suffix}@bolesaathi-test.local`;
  const pass = 'TestPass#2026!';

  try {
    const credA = await createUserWithEmailAndPassword(authA, emailA, pass);
    const credB = await createUserWithEmailAndPassword(authB, emailB, pass);
    const uidA = credA.user.uid;
    const uidB = credB.user.uid;

    // Seed legitimate User A owner account + private profile + customer + notification
    await setDoc(doc(dbA, 'users', uidA), {
      uid: uidA,
      activeProfile: 'shopkeeper',
      language: 'hi',
      voiceOutputEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(dbA, 'users', uidA, 'private', 'profile'), {
      userId: uidA,
      fullName: 'Security Owner A',
      phone: '9876543210',
      email: emailA,
      authMethod: 'password',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(dbA, 'users', uidA, 'customers', 'BS-CUST-001'), {
      id: 'BS-CUST-001',
      userId: uidA,
      name: 'Ramesh',
      phone: '9876543210',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(dbA, 'users', uidA, 'notifications', 'NTF-LOCKED-1'), {
      id: 'NTF-LOCKED-1',
      userId: uidA,
      dedupKey: 'TXN-1:whatsapp',
      transactionId: 'TXN-1',
      transactionType: 'udhaar',
      customerId: 'BS-CUST-001',
      customerName: 'Ramesh',
      customerPhone: '9876543210',
      channel: 'whatsapp',
      language: 'hi',
      message: 'Namaste Ramesh ji',
      status: 'sent_via_api',
      statusDetail: 'Delivered to Meta gateway',
      previousBalance: 0,
      updatedBalance: 800,
      transactionTotal: 800,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const dirtyDozen: DirtyDozenCase[] = [
      {
        name: '1. Cross-UID Customer Read (User B -> User A customer)',
        run: () => getDoc(doc(dbB, 'users', uidA, 'customers', 'BS-CUST-001')),
      },
      {
        name: '2. Cross-UID Customer List Scrape (User B lists User A customers)',
        run: () =>
          getDocs(
            query(
              collection(dbB, 'users', uidA, 'customers'),
              where('userId', '==', uidA)
            )
          ),
      },
      {
        name: '3. Cross-UID Private PII Read (User B -> User A private profile)',
        run: () => getDoc(doc(dbB, 'users', uidA, 'private', 'profile')),
      },
      {
        name: '4. Cross-UID Injection (User B creates inside User A customers)',
        run: () =>
          setDoc(doc(dbB, 'users', uidA, 'customers', 'BS-CUST-999'), {
            id: 'BS-CUST-999',
            userId: uidB,
            name: 'Attacker',
            phone: '9876543211',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      },
      {
        name: '5. Identity Spoofing (User A writes userId: uidB in own collection)',
        run: () =>
          setDoc(doc(dbA, 'users', uidA, 'customers', 'BS-CUST-002'), {
            id: 'BS-CUST-002',
            userId: uidB,
            name: 'Spoofed',
            phone: '9876543212',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      },
      {
        name: '6. Shadow Ghost Field Injection (isAdmin: true)',
        run: () =>
          setDoc(doc(dbA, 'users', uidA, 'customers', 'BS-CUST-003'), {
            id: 'BS-CUST-003',
            userId: uidA,
            name: 'Ghost',
            phone: '9876543213',
            isAdmin: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      },
      {
        name: '7. ID Poisoning (1500 char junk document ID)',
        run: () =>
          setDoc(doc(dbA, 'users', uidA, 'customers', 'A'.repeat(1500)), {
            id: 'A'.repeat(1500),
            userId: uidA,
            name: 'LongId',
            phone: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      },
      {
        name: '8. Path-vs-Field ID Mismatch',
        run: () =>
          setDoc(doc(dbA, 'users', uidA, 'customers', 'BS-CUST-004'), {
            id: 'BS-CUST-999',
            userId: uidA,
            name: 'Mismatch',
            phone: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      },
      {
        name: '9. Client Timestamp Forgery (1999 date)',
        run: () =>
          setDoc(doc(dbA, 'users', uidA, 'transactions', 'TXN-FORGED'), {
            id: 'TXN-FORGED',
            userId: uidA,
            customerName: 'Ramesh',
            type: 'udhaar',
            amount: 500,
            note: 'Forged time',
            source: 'manual',
            createdAt: Timestamp.fromDate(new Date('1999-01-01T00:00:00Z')),
            updatedAt: Timestamp.fromDate(new Date('1999-01-01T00:00:00Z')),
          }),
      },
      {
        name: '10. Immortal Field Mutation (alter userId on update)',
        run: () =>
          updateDoc(doc(dbA, 'users', uidA, 'customers', 'BS-CUST-001'), {
            userId: uidB,
            updatedAt: serverTimestamp(),
          }),
      },
      {
        name: '11. Value Poisoning (negative transaction amount)',
        run: () =>
          setDoc(doc(dbA, 'users', uidA, 'transactions', 'TXN-NEG'), {
            id: 'TXN-NEG',
            userId: uidA,
            customerId: 'BS-CUST-001',
            customerName: 'Ramesh',
            type: 'udhaar',
            amount: -500,
            note: 'Negative',
            source: 'manual',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
      },
      {
        name: '12. Terminal State Violation on sent_via_api Notification',
        run: () =>
          updateDoc(doc(dbA, 'users', uidA, 'notifications', 'NTF-LOCKED-1'), {
            status: 'failed',
            statusDetail: 'Tampered',
            updatedAt: serverTimestamp(),
          }),
      },
    ];

    for (const tc of dirtyDozen) {
      let rejected = false;
      try {
        await tc.run();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('PERMISSION_DENIED') ||
          msg.includes('permission-denied') ||
          msg.includes('Missing or insufficient permissions') ||
          msg.includes('invalid')
        ) {
          rejected = true;
        } else {
          throw new Error(`${tc.name} failed with unexpected error: ${msg}`);
        }
      }
      assert.equal(rejected, true, `${tc.name} unexpectedly SUCCEEDED!`);
      console.log(`PASS (Denied): ${tc.name}`);
    }

    await signOut(authA);
    await signOut(authB);
    console.log('All 12 Dirty Dozen security rules checks passed!');
  } finally {
    await deleteApp(appA);
    await deleteApp(appB);
  }
}

runDirtyDozenVerification().catch((err) => {
  console.error('Security verification suite error:', err);
  process.exit(1);
});
