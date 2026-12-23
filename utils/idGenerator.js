import Counter from '../models/Counter.js';

async function getNextSequence(sequenceName) {
  const counter = await Counter.findByIdAndUpdate(
    sequenceName,
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true }
  );
  return counter.seq;
}

export async function generateApplicationId() {
  const seq = await getNextSequence('applicationId');
  return `APP-${String(seq).padStart(4, '0')}`;
}

export async function generateCertificateId() {
  const seq = await getNextSequence('certificateId');
  return `CERT-${String(seq).padStart(4, '0')}`;
}
