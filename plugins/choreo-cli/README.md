# choreo-cli Plugin

Agent skill for Choreo Cloud through the `choreo` CLI (the Choreo CLI).

## Skills

| Skill | Triggers |
|-------|----------|
| **choreo-cli** | Run `choreo`; create, build, deploy or inspect an integration or an AI agent on Choreo Cloud; deploy a Choreo Cloud sample; get started on Choreo Cloud with an empty project |

## Getting Started

See the [installation instructions](../../README.md#installation) in the main README to install this plugin. The skill
drives the `choreo` CLI from [wso2/wso2-cli](https://github.com/wso2/wso2-cli#installation) with its `intg` and `am`
products; it offers to install what is missing and has you sign in with `choreo login`. Below are some prompts to try.

### Deploying a sample

```
> Deploy the Customer Support Agent sample to my Choreo Cloud project.
```
```
> What samples can I deploy on Choreo Cloud?
```

The skill reads the sample's `AGENTS.md` from [wso2/cloud-samples](https://github.com/wso2/cloud-samples), runs each
step with `choreo`, waits on builds and deploys, and ends with a chat message to the deployed agent. Run it again and it
picks up where the last session stopped.

### Working with integrations and agents

```
> Build and deploy my orders integration to Development.
```
```
> Attach my Anthropic LLM provider to the support agent and redeploy it.
```
```
> Why did my agent's last build fail?
```

An LLM provider's API key never passes through the agent: the skill gives you the two commands to run in your own
terminal.
