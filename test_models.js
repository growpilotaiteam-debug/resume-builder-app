const { GoogleGenerativeAI } = require('@google/generative-ai');
const genAI = new GoogleGenerativeAI('AIzaSyATVxr9_Ty4IAuK6EydWCezL6f608rQJdw');

const modelsToTest = [
    'gemini-1.5-flash',
    'gemini-1.5-flash-latest',
    'gemini-1.5-pro',
    'gemini-1.0-pro',
    'gemini-pro'
];

async function test() {
    for (const modelName of modelsToTest) {
        try {
            console.log('Testing ' + modelName + '...');
            const model = genAI.getGenerativeModel({ model: modelName });
            const result = await model.generateContent("Hello!");
            console.log('Success with ' + modelName + ': ' + result.response.text().substring(0, 10));
            break;
        } catch (e) {
            console.error('Failed ' + modelName + ': ' + e.message);
        }
    }
}
test();
