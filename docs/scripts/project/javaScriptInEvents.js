import * as Main from "./main.js"
import * as Battle from "./battle.js"
import * as Death from "./death.js"

const scriptsInEvents = {

	async EventMain_Event1_Act1(runtime, localVars)
	{
		await Main.start(runtime);
	},

	async EventBattle_Event1_Act1(runtime, localVars)
	{
		await Battle.start(runtime);
	},

	async EventDeathscreen_Event1_Act1(runtime, localVars)
	{
		await Death.start(runtime);
	}
};

globalThis.C3.JavaScriptInEvents = scriptsInEvents;
