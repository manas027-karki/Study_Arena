import { connectDatabase, disconnectDatabase } from '../config/database';
import { hashPassword } from '../modules/auth/password';
import { QuestionModel } from '../modules/questions/question.model';
import { SubjectModel } from '../modules/subjects/subject.model';
import { UserModel } from '../modules/users/user.model';

async function seed(): Promise<void> {
  await connectDatabase();

  const adminEmail = 'admin@quizarena.dev';
  const existingAdmin = await UserModel.findOne({ email: adminEmail }).select({ _id: 1 }).lean();
  if (existingAdmin === null) {
    await UserModel.create({
      email: adminEmail,
      passwordHash: await hashPassword('Admin123!'),
      displayName: 'QuizArena Admin',
      role: 'ADMIN',
    });
    console.info('Created admin user: admin@quizarena.dev / Admin123!');
  } else {
    console.info('Admin user already exists.');
  }

  let subject = await SubjectModel.findOne({ slug: 'javascript-basics' });
  if (subject === null) {
    subject = await SubjectModel.create({
      name: 'JavaScript Basics',
      slug: 'javascript-basics',
      description: 'Core JavaScript fundamentals for quick practice.',
      topics: [
        { name: 'Variables', slug: 'variables', isActive: true },
        { name: 'Functions', slug: 'functions', isActive: true },
      ],
      isActive: true,
      createdBy: (await UserModel.findOne({ email: adminEmail }).select({ _id: 1 }).lean())?._id,
    });
    console.info('Created sample subject.');
  } else {
    console.info('Sample subject already exists.');
  }

  const existingQuestions = await QuestionModel.countDocuments({ subjectId: subject._id });
  if (existingQuestions === 0) {
    const admin = await UserModel.findOne({ email: adminEmail }).select({ _id: 1 }).lean();
    const topicId = subject.topics[0]?._id;
    if (!topicId || !admin?._id) throw new Error('Missing topic/admin for seed');

    await QuestionModel.insertMany([
      {
        subjectId: subject._id,
        topicId,
        prompt: 'Which keyword declares a block-scoped variable in JavaScript?',
        options: [
          { id: 'a', text: 'var' },
          { id: 'b', text: 'let' },
          { id: 'c', text: 'function' },
          { id: 'd', text: 'class' },
        ],
        correctOptionId: 'b',
        explanation: 'let declares a block-scoped variable.',
        difficulty: 'EASY',
        status: 'PUBLISHED',
        version: 1,
        createdBy: admin._id,
        updatedBy: admin._id,
      },
      {
        subjectId: subject._id,
        topicId,
        prompt: 'What is the result of typeof null in JavaScript?',
        options: [
          { id: 'a', text: '"null"' },
          { id: 'b', text: '"object"' },
          { id: 'c', text: '"undefined"' },
          { id: 'd', text: '"number"' },
        ],
        correctOptionId: 'b',
        explanation: 'This is a historical JavaScript quirk.',
        difficulty: 'EASY',
        status: 'PUBLISHED',
        version: 1,
        createdBy: admin._id,
        updatedBy: admin._id,
      },
      {
        subjectId: subject._id,
        topicId,
        prompt: 'Which method converts a JSON string into a JavaScript value?',
        options: [
          { id: 'a', text: 'JSON.parse()' },
          { id: 'b', text: 'JSON.stringify()' },
          { id: 'c', text: 'JSON.toObject()' },
          { id: 'd', text: 'JSON.convert()' },
        ],
        correctOptionId: 'a',
        explanation: 'JSON.parse parses a JSON string.',
        difficulty: 'EASY',
        status: 'PUBLISHED',
        version: 1,
        createdBy: admin._id,
        updatedBy: admin._id,
      },
      {
        subjectId: subject._id,
        topicId,
        prompt: 'Which array method creates a new array with elements that pass a test?',
        options: [
          { id: 'a', text: 'map' },
          { id: 'b', text: 'filter' },
          { id: 'c', text: 'reduce' },
          { id: 'd', text: 'forEach' },
        ],
        correctOptionId: 'b',
        explanation: 'filter returns elements that satisfy the predicate.',
        difficulty: 'MEDIUM',
        status: 'PUBLISHED',
        version: 1,
        createdBy: admin._id,
        updatedBy: admin._id,
      },
      {
        subjectId: subject._id,
        topicId,
        prompt: 'What does === compare in JavaScript?',
        options: [
          { id: 'a', text: 'Only value' },
          { id: 'b', text: 'Only type' },
          { id: 'c', text: 'Value and type' },
          { id: 'd', text: 'Reference only' },
        ],
        correctOptionId: 'c',
        explanation: 'Strict equality checks both type and value.',
        difficulty: 'EASY',
        status: 'PUBLISHED',
        version: 1,
        createdBy: admin._id,
        updatedBy: admin._id,
      },
    ]);
    console.info('Created sample published questions.');
  } else {
    console.info('Sample questions already exist.');
  }

  await disconnectDatabase();
}

void seed().catch(async (error: unknown) => {
  console.error('Seed failed.', error);
  await disconnectDatabase();
  process.exit(1);
});
